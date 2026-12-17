import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { getUserFromBearer, isCoordinatorAdmin } from '../lib/auth.js';
import { requireSmtpEnv } from '../lib/env.js';
import { json } from '../lib/http.js';
import { sendMarketingEmail } from '../lib/mailer.js';
import { parseJsonBuffer } from '../lib/parseBody.js';
import {
  buildRaffleReservationEmailHtml,
  buildRaffleReservationEmailText,
} from '../lib/raffleEmailHtml.js';
import { getSupabaseAdmin } from '../lib/supabaseAdmin.js';

const bodySchema = z.object({
  raffleId: z.uuid(),
  numberValue: z.number().int().min(0),
});

function resolveSiteUrl(): string {
  const fromEnv = process.env.PUBLIC_APP_URL?.trim() || process.env.VITE_PUBLIC_APP_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, '')}`;
  return 'https://legionbacata.vercel.app';
}

export async function handleSendRaffleReservationEmail(
  req: VercelRequest,
  res: VercelResponse,
  rawBody: Buffer
): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).end('Method Not Allowed');
    return;
  }

  try {
    requireSmtpEnv();
  } catch {
    json(res, 503, {
      error: 'smtp_not_configured',
      message: 'Configura SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS y EMAIL_FROM en Vercel.',
    });
    return;
  }

  const actor = await getUserFromBearer(req.headers.authorization);
  if (!actor) {
    json(res, 401, { error: 'unauthorized' });
    return;
  }

  const allowed = await isCoordinatorAdmin(actor.id);
  if (!allowed) {
    json(res, 403, { error: 'forbidden', message: 'Solo coordinación puede enviar este correo.' });
    return;
  }

  const parsed = bodySchema.safeParse(parseJsonBuffer(rawBody));
  if (!parsed.success) {
    json(res, 400, { error: 'invalid_body', message: parsed.error.message });
    return;
  }

  const { raffleId, numberValue } = parsed.data;
  const supabase = getSupabaseAdmin();

  const { data: raffle, error: raffleErr } = await supabase
    .from('raffles')
    .select(
      'id, title, description, total_numbers, price_cents, lottery_name, winning_digits, draw_at'
    )
    .eq('id', raffleId)
    .maybeSingle();

  if (raffleErr || !raffle) {
    json(res, 404, { error: 'raffle_not_found', message: 'Sorteo no encontrado.' });
    return;
  }

  const { data: numberRow, error: numberErr } = await supabase
    .from('raffle_numbers')
    .select('id, status')
    .eq('raffle_id', raffleId)
    .eq('number_value', numberValue)
    .maybeSingle();

  if (numberErr || !numberRow || numberRow.status !== 'reserved') {
    json(res, 400, {
      error: 'number_not_reserved',
      message: 'Ese número no está reservado y verificado.',
    });
    return;
  }

  const { data: link, error: linkErr } = await supabase
    .from('raffle_order_numbers')
    .select('order_id')
    .eq('raffle_number_id', numberRow.id)
    .maybeSingle();

  if (linkErr || !link) {
    json(res, 404, { error: 'order_not_found', message: 'No hay pedido asociado a ese número.' });
    return;
  }

  const { data: order, error: orderErr } = await supabase
    .from('raffle_orders')
    .select('id, buyer_name, buyer_email, buyer_phone, status, reviewed_at, updated_at, created_at')
    .eq('id', link.order_id)
    .maybeSingle();

  if (orderErr || !order || order.status !== 'reserved') {
    json(res, 400, {
      error: 'order_not_reserved',
      message: 'El pedido no está en estado reservado.',
    });
    return;
  }

  const { data: allLinks, error: allLinksErr } = await supabase
    .from('raffle_order_numbers')
    .select('raffle_number_id')
    .eq('order_id', order.id);

  if (allLinksErr) {
    json(res, 500, { error: 'lookup_failed', message: allLinksErr.message });
    return;
  }

  const numberIds = (allLinks ?? []).map((row) => row.raffle_number_id as string);
  let numberValues: number[] = [numberValue];
  if (numberIds.length > 0) {
    const { data: nums, error: numsErr } = await supabase
      .from('raffle_numbers')
      .select('number_value')
      .in('id', numberIds)
      .order('number_value', { ascending: true });
    if (numsErr) {
      json(res, 500, { error: 'lookup_failed', message: numsErr.message });
      return;
    }
    numberValues = (nums ?? []).map((n) => n.number_value as number);
  }

  const siteUrl = resolveSiteUrl();
  const logoUrl = `${siteUrl}/escudo-barra.webp`;
  const reservedAt = String(order.reviewed_at ?? order.updated_at ?? order.created_at);
  const emailPayload = {
    buyerName: String(order.buyer_name),
    buyerEmail: String(order.buyer_email),
    buyerPhone: order.buyer_phone ? String(order.buyer_phone) : null,
    numberValues,
    reservedAt,
    orderId: String(order.id),
    raffle: {
      title: String(raffle.title),
      description: raffle.description ? String(raffle.description) : null,
      totalNumbers: Number(raffle.total_numbers),
      priceCents: Number(raffle.price_cents),
      lotteryName: String(raffle.lottery_name),
      winningDigits: Number(raffle.winning_digits),
      drawAt: String(raffle.draw_at),
    },
    logoUrl,
    siteUrl,
  };

  const { EMAIL_FROM } = requireSmtpEnv();
  const subject = `Reserva confirmada · ${emailPayload.raffle.title}`;

  try {
    await sendMarketingEmail({
      to: emailPayload.buyerEmail,
      subject,
      html: buildRaffleReservationEmailHtml(emailPayload),
      text: buildRaffleReservationEmailText(emailPayload),
      from: EMAIL_FROM,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudo enviar el correo.';
    json(res, 500, { error: 'send_failed', message });
    return;
  }

  json(res, 200, {
    ok: true,
    to: emailPayload.buyerEmail,
    numberValues,
    orderId: order.id,
  });
}
