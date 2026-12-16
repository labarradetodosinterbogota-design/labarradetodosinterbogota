/*
  Módulo de sorteos:
  - Coordinadores crean sorteos (100–500 números), lotería local y fecha de juego.
  - Público elige números, sube comprobante; coordinación verifica y reserva.
*/

CREATE TABLE IF NOT EXISTS public.raffles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  total_numbers integer NOT NULL
    CHECK (total_numbers IN (100, 200, 300, 400, 500)),
  price_cents integer NOT NULL CHECK (price_cents > 0),
  lottery_name text NOT NULL,
  winning_digits integer NOT NULL CHECK (winning_digits IN (2, 3, 4)),
  draw_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'closed', 'drawn')),
  created_by uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS raffles_status_draw_idx ON public.raffles (status, draw_at);

CREATE TABLE IF NOT EXISTS public.raffle_numbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raffle_id uuid NOT NULL REFERENCES public.raffles (id) ON DELETE CASCADE,
  number_value integer NOT NULL CHECK (number_value >= 0),
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'pending', 'reserved')),
  UNIQUE (raffle_id, number_value)
);

CREATE INDEX IF NOT EXISTS raffle_numbers_raffle_status_idx
  ON public.raffle_numbers (raffle_id, status);

CREATE TABLE IF NOT EXISTS public.raffle_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raffle_id uuid NOT NULL REFERENCES public.raffles (id) ON DELETE CASCADE,
  buyer_name text NOT NULL,
  buyer_email text NOT NULL,
  buyer_phone text,
  user_id uuid REFERENCES public.users (id) ON DELETE SET NULL,
  payment_storage_path text,
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'reserved', 'rejected')),
  review_note text,
  reviewed_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS raffle_orders_raffle_status_idx
  ON public.raffle_orders (raffle_id, status);

CREATE TABLE IF NOT EXISTS public.raffle_order_numbers (
  order_id uuid NOT NULL REFERENCES public.raffle_orders (id) ON DELETE CASCADE,
  raffle_number_id uuid NOT NULL REFERENCES public.raffle_numbers (id) ON DELETE CASCADE,
  PRIMARY KEY (order_id, raffle_number_id),
  UNIQUE (raffle_number_id)
);

ALTER TABLE public.raffles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.raffle_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.raffle_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.raffle_order_numbers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "raffles_select_public" ON public.raffles;
CREATE POLICY "raffles_select_public"
  ON public.raffles FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "raffles_admin_all" ON public.raffles;
CREATE POLICY "raffles_admin_all"
  ON public.raffles FOR ALL
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "raffle_numbers_select_public" ON public.raffle_numbers;
CREATE POLICY "raffle_numbers_select_public"
  ON public.raffle_numbers FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "raffle_numbers_admin_all" ON public.raffle_numbers;
CREATE POLICY "raffle_numbers_admin_all"
  ON public.raffle_numbers FOR ALL
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "raffle_orders_select_admin_or_own" ON public.raffle_orders;
CREATE POLICY "raffle_orders_select_admin_or_own"
  ON public.raffle_orders FOR SELECT
  TO authenticated
  USING (
    public.is_current_user_coordinator_admin()
    OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS "raffle_orders_select_anon_none" ON public.raffle_orders;
-- Anon no lee pedidos (privacidad). Coordinadores/authenticated con RLS arriba.

DROP POLICY IF EXISTS "raffle_orders_admin_update" ON public.raffle_orders;
CREATE POLICY "raffle_orders_admin_update"
  ON public.raffle_orders FOR UPDATE
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "raffle_order_numbers_select_admin_or_buyer" ON public.raffle_order_numbers;
CREATE POLICY "raffle_order_numbers_select_admin_or_buyer"
  ON public.raffle_order_numbers FOR SELECT
  TO authenticated
  USING (
    public.is_current_user_coordinator_admin()
    OR EXISTS (
      SELECT 1 FROM public.raffle_orders o
      WHERE o.id = order_id AND o.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "raffle_order_numbers_admin_all" ON public.raffle_order_numbers;
CREATE POLICY "raffle_order_numbers_admin_all"
  ON public.raffle_order_numbers FOR ALL
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

-- Genera números al crear sorteo
CREATE OR REPLACE FUNCTION public.create_raffle_with_numbers(
  p_title text,
  p_description text,
  p_total_numbers integer,
  p_price_cents integer,
  p_lottery_name text,
  p_winning_digits integer,
  p_draw_at timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raffle_id uuid;
  v_i integer;
BEGIN
  IF NOT public.is_current_user_coordinator_admin() THEN
    RAISE EXCEPTION 'Solo coordinación puede crear sorteos.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_total_numbers NOT IN (100, 200, 300, 400, 500) THEN
    RAISE EXCEPTION 'Cantidad de números no permitida.';
  END IF;

  INSERT INTO public.raffles (
    title, description, total_numbers, price_cents,
    lottery_name, winning_digits, draw_at, created_by
  ) VALUES (
    btrim(p_title),
    NULLIF(btrim(p_description), ''),
    p_total_numbers,
    p_price_cents,
    btrim(p_lottery_name),
    p_winning_digits,
    p_draw_at,
    auth.uid()
  )
  RETURNING id INTO v_raffle_id;

  FOR v_i IN 0..(p_total_numbers - 1) LOOP
    INSERT INTO public.raffle_numbers (raffle_id, number_value, status)
    VALUES (v_raffle_id, v_i, 'available');
  END LOOP;

  RETURN v_raffle_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_raffle_with_numbers(
  text, text, integer, integer, text, integer, timestamptz
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_raffle_with_numbers(
  text, text, integer, integer, text, integer, timestamptz
) TO authenticated;

-- Reserva pública: elige números + comprobante
CREATE OR REPLACE FUNCTION public.submit_raffle_order(
  p_raffle_id uuid,
  p_buyer_name text,
  p_buyer_email text,
  p_buyer_phone text,
  p_number_values integer[],
  p_payment_storage_path text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id uuid;
  v_status text;
  v_draw timestamptz;
  v_num_id uuid;
  v_val integer;
BEGIN
  IF p_number_values IS NULL OR cardinality(p_number_values) < 1 THEN
    RAISE EXCEPTION 'Debes elegir al menos un número.';
  END IF;

  IF p_payment_storage_path IS NULL OR btrim(p_payment_storage_path) = '' THEN
    RAISE EXCEPTION 'Debes adjuntar el comprobante de pago.';
  END IF;

  SELECT r.status, r.draw_at INTO v_status, v_draw
  FROM public.raffles r
  WHERE r.id = p_raffle_id;

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Sorteo no encontrado.';
  END IF;

  IF v_status <> 'open' THEN
    RAISE EXCEPTION 'Este sorteo no está abierto para reservas.';
  END IF;

  IF v_draw <= now() THEN
    RAISE EXCEPTION 'La fecha límite del sorteo ya pasó.';
  END IF;

  INSERT INTO public.raffle_orders (
    raffle_id, buyer_name, buyer_email, buyer_phone, user_id,
    payment_storage_path, status
  ) VALUES (
    p_raffle_id,
    btrim(p_buyer_name),
    lower(btrim(p_buyer_email)),
    NULLIF(btrim(COALESCE(p_buyer_phone, '')), ''),
    auth.uid(),
    btrim(p_payment_storage_path),
    'pending_verification'
  )
  RETURNING id INTO v_order_id;

  FOREACH v_val IN ARRAY p_number_values LOOP
    UPDATE public.raffle_numbers
    SET status = 'pending'
    WHERE raffle_id = p_raffle_id
      AND number_value = v_val
      AND status = 'available'
    RETURNING id INTO v_num_id;

    IF v_num_id IS NULL THEN
      RAISE EXCEPTION 'El número % ya no está disponible.', v_val
        USING ERRCODE = 'check_violation';
    END IF;

    INSERT INTO public.raffle_order_numbers (order_id, raffle_number_id)
    VALUES (v_order_id, v_num_id);
  END LOOP;

  RETURN v_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_raffle_order(
  uuid, text, text, text, integer[], text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_raffle_order(
  uuid, text, text, text, integer[], text
) TO anon, authenticated;

-- Verificación del coordinador
CREATE OR REPLACE FUNCTION public.review_raffle_order(
  p_order_id uuid,
  p_approve boolean,
  p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_raffle_id uuid;
BEGIN
  IF NOT public.is_current_user_coordinator_admin() THEN
    RAISE EXCEPTION 'Solo coordinación puede verificar pagos.'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT o.status, o.raffle_id INTO v_status, v_raffle_id
  FROM public.raffle_orders o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Pedido no encontrado.';
  END IF;

  IF v_status <> 'pending_verification' THEN
    RAISE EXCEPTION 'Este pedido ya fue revisado.';
  END IF;

  IF p_approve THEN
    UPDATE public.raffle_orders
    SET
      status = 'reserved',
      review_note = NULLIF(btrim(COALESCE(p_note, '')), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
    WHERE id = p_order_id;

    UPDATE public.raffle_numbers n
    SET status = 'reserved'
    FROM public.raffle_order_numbers ron
    WHERE ron.order_id = p_order_id
      AND ron.raffle_number_id = n.id;
  ELSE
    UPDATE public.raffle_orders
    SET
      status = 'rejected',
      review_note = NULLIF(btrim(COALESCE(p_note, '')), ''),
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
    WHERE id = p_order_id;

    UPDATE public.raffle_numbers n
    SET status = 'available'
    FROM public.raffle_order_numbers ron
    WHERE ron.order_id = p_order_id
      AND ron.raffle_number_id = n.id
      AND n.status = 'pending';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_raffle_order(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_raffle_order(uuid, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_raffle_status(p_raffle_id uuid, p_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_coordinator_admin() THEN
    RAISE EXCEPTION 'Solo coordinación puede cambiar el estado del sorteo.';
  END IF;
  IF p_status NOT IN ('open', 'closed', 'drawn') THEN
    RAISE EXCEPTION 'Estado inválido.';
  END IF;
  UPDATE public.raffles
  SET status = p_status, updated_at = now()
  WHERE id = p_raffle_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_raffle_status(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_raffle_status(uuid, text) TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'raffle-payments',
  'raffle-payments',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Raffle payments insert public" ON storage.objects;
CREATE POLICY "Raffle payments insert public"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'raffle-payments');

DROP POLICY IF EXISTS "Raffle payments read admin" ON storage.objects;
CREATE POLICY "Raffle payments read admin"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'raffle-payments'
    AND public.is_current_user_coordinator_admin()
  );

DROP POLICY IF EXISTS "Raffle payments delete admin" ON storage.objects;
CREATE POLICY "Raffle payments delete admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'raffle-payments'
    AND public.is_current_user_coordinator_admin()
  );
