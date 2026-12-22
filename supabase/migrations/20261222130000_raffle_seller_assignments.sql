/*
  Reserva previa de sorteo para vendedores:
  - Coordinación asigna números a integrantes para que los vendan.
  - Esa asignación NO bloquea la compra pública: cualquier persona puede
    reservar el mismo número si adjunta comprobante y coordinación verifica.
*/

CREATE TABLE IF NOT EXISTS public.raffle_seller_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  raffle_id uuid NOT NULL REFERENCES public.raffles (id) ON DELETE CASCADE,
  seller_user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  note text,
  created_by uuid NOT NULL REFERENCES public.users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS raffle_seller_assignments_raffle_idx
  ON public.raffle_seller_assignments (raffle_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.raffle_seller_assignment_numbers (
  assignment_id uuid NOT NULL REFERENCES public.raffle_seller_assignments (id) ON DELETE CASCADE,
  raffle_number_id uuid NOT NULL REFERENCES public.raffle_numbers (id) ON DELETE CASCADE,
  PRIMARY KEY (assignment_id, raffle_number_id),
  UNIQUE (raffle_number_id)
);

CREATE INDEX IF NOT EXISTS raffle_seller_assignment_numbers_number_idx
  ON public.raffle_seller_assignment_numbers (raffle_number_id);

ALTER TABLE public.raffle_seller_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.raffle_seller_assignment_numbers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "raffle_seller_assignments_admin_all" ON public.raffle_seller_assignments;
CREATE POLICY "raffle_seller_assignments_admin_all"
  ON public.raffle_seller_assignments FOR ALL
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

DROP POLICY IF EXISTS "raffle_seller_assignment_numbers_admin_all" ON public.raffle_seller_assignment_numbers;
CREATE POLICY "raffle_seller_assignment_numbers_admin_all"
  ON public.raffle_seller_assignment_numbers FOR ALL
  TO authenticated
  USING (public.is_current_user_coordinator_admin())
  WITH CHECK (public.is_current_user_coordinator_admin());

CREATE OR REPLACE FUNCTION public.assign_raffle_numbers_to_seller(
  p_raffle_id uuid,
  p_seller_user_id uuid,
  p_number_values integer[],
  p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raffle_status text;
  v_seller_status text;
  v_assignment_id uuid;
  v_val integer;
  v_num_id uuid;
  v_num_status text;
  v_existing uuid;
BEGIN
  IF NOT public.is_current_user_coordinator_admin() THEN
    RAISE EXCEPTION 'Solo coordinación puede asignar números a vendedores.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_number_values IS NULL OR cardinality(p_number_values) < 1 THEN
    RAISE EXCEPTION 'Debes elegir al menos un número para asignar.';
  END IF;

  SELECT r.status INTO v_raffle_status
  FROM public.raffles r
  WHERE r.id = p_raffle_id;

  IF v_raffle_status IS NULL THEN
    RAISE EXCEPTION 'Sorteo no encontrado.';
  END IF;

  IF v_raffle_status = 'drawn' THEN
    RAISE EXCEPTION 'No se pueden asignar números de un sorteo ya jugado.';
  END IF;

  SELECT u.status INTO v_seller_status
  FROM public.users u
  WHERE u.id = p_seller_user_id;

  IF v_seller_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'El vendedor debe ser un integrante activo.';
  END IF;

  INSERT INTO public.raffle_seller_assignments (
    raffle_id, seller_user_id, note, created_by
  ) VALUES (
    p_raffle_id,
    p_seller_user_id,
    NULLIF(btrim(COALESCE(p_note, '')), ''),
    auth.uid()
  )
  RETURNING id INTO v_assignment_id;

  FOREACH v_val IN ARRAY p_number_values LOOP
    SELECT n.id, n.status
    INTO v_num_id, v_num_status
    FROM public.raffle_numbers n
    WHERE n.raffle_id = p_raffle_id
      AND n.number_value = v_val
    FOR UPDATE;

    IF v_num_id IS NULL THEN
      RAISE EXCEPTION 'El número % no existe en este sorteo.', v_val
        USING ERRCODE = 'check_violation';
    END IF;

    IF v_num_status <> 'available' THEN
      RAISE EXCEPTION 'El número % no está disponible para asignar.', v_val
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT san.raffle_number_id INTO v_existing
    FROM public.raffle_seller_assignment_numbers san
    WHERE san.raffle_number_id = v_num_id;

    IF v_existing IS NOT NULL THEN
      RAISE EXCEPTION 'El número % ya está asignado a un vendedor.', v_val
        USING ERRCODE = 'check_violation';
    END IF;

    INSERT INTO public.raffle_seller_assignment_numbers (assignment_id, raffle_number_id)
    VALUES (v_assignment_id, v_num_id);

    -- El número sigue disponible: la asignación no bloquea la compra pública.
    v_num_id := NULL;
    v_num_status := NULL;
    v_existing := NULL;
  END LOOP;

  RETURN v_assignment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_raffle_numbers_to_seller(uuid, uuid, integer[], text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_raffle_numbers_to_seller(uuid, uuid, integer[], text) TO authenticated;

CREATE OR REPLACE FUNCTION public.release_raffle_seller_assignment(
  p_assignment_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.is_current_user_coordinator_admin() THEN
    RAISE EXCEPTION 'Solo coordinación puede liberar asignaciones de vendedores.'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT a.id INTO v_id
  FROM public.raffle_seller_assignments a
  WHERE a.id = p_assignment_id
  FOR UPDATE;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Asignación no encontrada.';
  END IF;

  DELETE FROM public.raffle_seller_assignments
  WHERE id = p_assignment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.release_raffle_seller_assignment(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_raffle_seller_assignment(uuid) TO authenticated;

-- Compra pública: un número asignado a vendedor sigue siendo comprable.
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

    -- Libera el vínculo de pedidos rechazados para poder reutilizar el número.
    DELETE FROM public.raffle_order_numbers ron
    USING public.raffle_orders o
    WHERE ron.order_id = o.id
      AND ron.raffle_number_id = v_num_id
      AND o.status = 'rejected';

    INSERT INTO public.raffle_order_numbers (order_id, raffle_number_id)
    VALUES (v_order_id, v_num_id);

    v_num_id := NULL;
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

-- Al verificar el pago, el número queda reservado y sale de la asignación del vendedor.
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

    DELETE FROM public.raffle_seller_assignment_numbers san
    USING public.raffle_order_numbers ron
    WHERE ron.order_id = p_order_id
      AND san.raffle_number_id = ron.raffle_number_id;

    DELETE FROM public.raffle_seller_assignments a
    WHERE a.raffle_id = v_raffle_id
      AND NOT EXISTS (
        SELECT 1
        FROM public.raffle_seller_assignment_numbers san
        WHERE san.assignment_id = a.id
      );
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

COMMENT ON TABLE public.raffle_seller_assignments IS
  'Reserva previa de números para vendedores; no bloquea la compra pública con comprobante.';
