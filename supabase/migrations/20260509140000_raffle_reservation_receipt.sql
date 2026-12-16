/*
  Comprobante de reserva (solo lectura):
  - El comprador consulta con correo + número ya reservado.
  - Devuelve datos inmutables del pedido y del sorteo (sin UPDATE).
*/

CREATE OR REPLACE FUNCTION public.get_raffle_reservation_receipt(
  p_raffle_id uuid,
  p_buyer_email text,
  p_number_value integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_order public.raffle_orders%ROWTYPE;
  v_raffle public.raffles%ROWTYPE;
  v_numbers integer[];
BEGIN
  v_email := lower(btrim(COALESCE(p_buyer_email, '')));
  IF v_email = '' OR position('@' in v_email) = 0 THEN
    RAISE EXCEPTION 'Indica el correo con el que reservaste.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_number_value IS NULL OR p_number_value < 0 THEN
    RAISE EXCEPTION 'Número de sorteo inválido.';
  END IF;

  SELECT r.* INTO v_raffle
  FROM public.raffles r
  WHERE r.id = p_raffle_id;

  IF v_raffle.id IS NULL THEN
    RAISE EXCEPTION 'Sorteo no encontrado.';
  END IF;

  SELECT o.* INTO v_order
  FROM public.raffle_orders o
  INNER JOIN public.raffle_order_numbers ron ON ron.order_id = o.id
  INNER JOIN public.raffle_numbers n ON n.id = ron.raffle_number_id
  WHERE o.raffle_id = p_raffle_id
    AND o.status = 'reserved'
    AND lower(btrim(o.buyer_email)) = v_email
    AND n.number_value = p_number_value
    AND n.status = 'reserved'
  LIMIT 1;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'No hay una reserva verificada para ese correo y número.'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT coalesce(array_agg(n.number_value ORDER BY n.number_value), ARRAY[]::integer[])
  INTO v_numbers
  FROM public.raffle_order_numbers ron
  INNER JOIN public.raffle_numbers n ON n.id = ron.raffle_number_id
  WHERE ron.order_id = v_order.id;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'buyer_name', v_order.buyer_name,
    'buyer_email', v_order.buyer_email,
    'buyer_phone', v_order.buyer_phone,
    'number_values', to_jsonb(v_numbers),
    'requested_number', p_number_value,
    'reserved_at', coalesce(v_order.reviewed_at, v_order.updated_at, v_order.created_at),
    'created_at', v_order.created_at,
    'raffle', jsonb_build_object(
      'id', v_raffle.id,
      'title', v_raffle.title,
      'description', v_raffle.description,
      'total_numbers', v_raffle.total_numbers,
      'price_cents', v_raffle.price_cents,
      'lottery_name', v_raffle.lottery_name,
      'winning_digits', v_raffle.winning_digits,
      'draw_at', v_raffle.draw_at,
      'status', v_raffle.status
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_raffle_reservation_receipt(uuid, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_raffle_reservation_receipt(uuid, text, integer) TO anon, authenticated;

COMMENT ON FUNCTION public.get_raffle_reservation_receipt(uuid, text, integer) IS
  'Lectura de comprobante de reserva verificada; no modifica datos.';
