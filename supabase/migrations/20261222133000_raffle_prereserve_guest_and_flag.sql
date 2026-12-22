/*
  Pre-reserva de sorteo:
  - Se puede asignar a un integrante activo o a cualquier persona (nombre/correo).
  - El público ve el número en otro color, pero puede comprarlo con comprobante.
*/

ALTER TABLE public.raffle_seller_assignments
  ALTER COLUMN seller_user_id DROP NOT NULL;

ALTER TABLE public.raffle_seller_assignments
  ADD COLUMN IF NOT EXISTS seller_name text,
  ADD COLUMN IF NOT EXISTS seller_email text,
  ADD COLUMN IF NOT EXISTS seller_phone text;

UPDATE public.raffle_seller_assignments a
SET
  seller_name = COALESCE(NULLIF(btrim(a.seller_name), ''), u.full_name, 'Vendedor'),
  seller_email = COALESCE(NULLIF(btrim(a.seller_email), ''), u.email, ''),
  seller_phone = COALESCE(a.seller_phone, u.phone)
FROM public.users u
WHERE a.seller_user_id = u.id
  AND (a.seller_name IS NULL OR btrim(a.seller_name) = '');

ALTER TABLE public.raffle_numbers
  ADD COLUMN IF NOT EXISTS pre_reserved boolean NOT NULL DEFAULT false;

UPDATE public.raffle_numbers n
SET pre_reserved = true
WHERE EXISTS (
  SELECT 1
  FROM public.raffle_seller_assignment_numbers san
  WHERE san.raffle_number_id = n.id
);

DROP FUNCTION IF EXISTS public.assign_raffle_numbers_to_seller(uuid, uuid, integer[], text);

CREATE OR REPLACE FUNCTION public.assign_raffle_numbers_to_seller(
  p_raffle_id uuid,
  p_seller_user_id uuid,
  p_seller_name text,
  p_seller_email text,
  p_seller_phone text,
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
  v_name text;
  v_email text;
  v_phone text;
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

  IF p_seller_user_id IS NOT NULL THEN
    SELECT u.status, u.full_name, u.email, u.phone
    INTO v_seller_status, v_name, v_email, v_phone
    FROM public.users u
    WHERE u.id = p_seller_user_id;

    IF v_seller_status IS DISTINCT FROM 'active' THEN
      RAISE EXCEPTION 'El vendedor debe ser un integrante activo.';
    END IF;
  ELSE
    v_name := btrim(COALESCE(p_seller_name, ''));
    v_email := lower(btrim(COALESCE(p_seller_email, '')));
    v_phone := NULLIF(btrim(COALESCE(p_seller_phone, '')), '');

    IF v_name = '' THEN
      RAISE EXCEPTION 'Indica el nombre de la persona a quien asignas los números.';
    END IF;

    IF v_email = '' OR position('@' in v_email) = 0 THEN
      RAISE EXCEPTION 'Indica un correo válido para la pre-reserva.';
    END IF;
  END IF;

  INSERT INTO public.raffle_seller_assignments (
    raffle_id, seller_user_id, seller_name, seller_email, seller_phone, note, created_by
  ) VALUES (
    p_raffle_id,
    p_seller_user_id,
    v_name,
    v_email,
    v_phone,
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

    UPDATE public.raffle_numbers
    SET pre_reserved = true
    WHERE id = v_num_id;

    v_num_id := NULL;
    v_num_status := NULL;
    v_existing := NULL;
  END LOOP;

  RETURN v_assignment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_raffle_numbers_to_seller(
  uuid, uuid, text, text, text, integer[], text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.assign_raffle_numbers_to_seller(
  uuid, uuid, text, text, text, integer[], text
) TO authenticated;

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

  UPDATE public.raffle_numbers n
  SET pre_reserved = false
  FROM public.raffle_seller_assignment_numbers san
  WHERE san.assignment_id = p_assignment_id
    AND san.raffle_number_id = n.id
    AND n.status = 'available';

  DELETE FROM public.raffle_seller_assignments
  WHERE id = p_assignment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.release_raffle_seller_assignment(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_raffle_seller_assignment(uuid) TO authenticated;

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
    SET status = 'reserved', pre_reserved = false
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
    SET
      status = 'available',
      pre_reserved = EXISTS (
        SELECT 1
        FROM public.raffle_seller_assignment_numbers san
        WHERE san.raffle_number_id = n.id
      )
    FROM public.raffle_order_numbers ron
    WHERE ron.order_id = p_order_id
      AND ron.raffle_number_id = n.id
      AND n.status = 'pending';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.review_raffle_order(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_raffle_order(uuid, boolean, text) TO authenticated;
