/*
  Coordinadores: editar metadatos del sorteo y eliminarlo.
  La cantidad de números (total_numbers) no se cambia aquí para no romper reservas.
*/

CREATE OR REPLACE FUNCTION public.update_raffle_details(
  p_raffle_id uuid,
  p_title text,
  p_description text,
  p_price_cents integer,
  p_lottery_name text,
  p_winning_digits integer,
  p_draw_at timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_coordinator_admin() THEN
    RAISE EXCEPTION 'Solo coordinación puede editar sorteos.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_price_cents IS NULL OR p_price_cents < 1 THEN
    RAISE EXCEPTION 'El valor por número debe ser mayor a 0.';
  END IF;

  IF p_winning_digits NOT IN (2, 3, 4) THEN
    RAISE EXCEPTION 'Dígitos ganadores inválidos.';
  END IF;

  IF p_title IS NULL OR btrim(p_title) = '' THEN
    RAISE EXCEPTION 'El título es obligatorio.';
  END IF;

  UPDATE public.raffles
  SET
    title = btrim(p_title),
    description = NULLIF(btrim(COALESCE(p_description, '')), ''),
    price_cents = p_price_cents,
    lottery_name = btrim(p_lottery_name),
    winning_digits = p_winning_digits,
    draw_at = p_draw_at,
    updated_at = now()
  WHERE id = p_raffle_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sorteo no encontrado.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.update_raffle_details(
  uuid, text, text, integer, text, integer, timestamptz
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_raffle_details(
  uuid, text, text, integer, text, integer, timestamptz
) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_raffle(p_raffle_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_current_user_coordinator_admin() THEN
    RAISE EXCEPTION 'Solo coordinación puede eliminar sorteos.'
      USING ERRCODE = 'check_violation';
  END IF;

  DELETE FROM public.raffles WHERE id = p_raffle_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sorteo no encontrado.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_raffle(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_raffle(uuid) TO authenticated;
