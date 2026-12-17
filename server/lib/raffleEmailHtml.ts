function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatRaffleNumber(value: number, totalNumbers: number): string {
  const width = totalNumbers <= 100 ? 2 : 3;
  return String(value).padStart(width, '0');
}

function formatCop(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' });
}

export type RaffleReservationEmailPayload = {
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string | null;
  numberValues: number[];
  reservedAt: string;
  orderId: string;
  raffle: {
    title: string;
    description: string | null;
    totalNumbers: number;
    priceCents: number;
    lotteryName: string;
    winningDigits: number;
    drawAt: string;
  };
  logoUrl: string;
  siteUrl: string;
};

export function buildRaffleReservationEmailHtml(payload: RaffleReservationEmailPayload): string {
  const numbersLabel = payload.numberValues
    .map((n) => formatRaffleNumber(n, payload.raffle.totalNumbers))
    .join(', ');
  const desc = payload.raffle.description?.trim()
    ? `<p style="margin:0 0 12px;color:#54483F;font-size:14px;line-height:1.5;">${escapeHtml(
        payload.raffle.description.trim()
      )}</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Reserva de sorteo</title>
</head>
<body style="margin:0;padding:0;background:#F6F5F4;font-family:Arial,Helvetica,sans-serif;color:#24221F;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F6F5F4;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #D5D2CE;">
          <tr>
            <td style="background:#24221F;padding:20px 24px;text-align:center;">
              <img src="${escapeHtml(payload.logoUrl)}" alt="Legión Bacatá" width="72" height="72" style="display:block;margin:0 auto 12px;border-radius:8px;background:#FFFFFF;object-fit:contain;" />
              <p style="margin:0;color:#C49F65;font-size:18px;font-weight:700;">Legión Bacatá Inter Bogotá</p>
              <p style="margin:6px 0 0;color:#ECEAE8;font-size:13px;">Confirmación de reserva de sorteo</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <p style="margin:0 0 12px;font-size:16px;">Hola <strong>${escapeHtml(payload.buyerName)}</strong>,</p>
              <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#54483F;">
                Tu reserva fue verificada por coordinación. Estos son los datos oficiales del sorteo:
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF7F2;border:1px solid #E8D9C8;border-radius:8px;margin-bottom:16px;">
                <tr>
                  <td style="padding:16px;">
                    <p style="margin:0 0 8px;font-size:16px;font-weight:700;color:#24221F;">${escapeHtml(
                      payload.raffle.title
                    )}</p>
                    ${desc}
                    <p style="margin:0 0 6px;font-size:14px;"><span style="color:#847B74;">Números reservados:</span> <strong style="color:#B89454;">${escapeHtml(
                      numbersLabel
                    )}</strong></p>
                    <p style="margin:0 0 6px;font-size:14px;"><span style="color:#847B74;">Titular:</span> ${escapeHtml(
                      payload.buyerName
                    )}</p>
                    <p style="margin:0 0 6px;font-size:14px;"><span style="color:#847B74;">Correo:</span> ${escapeHtml(
                      payload.buyerEmail
                    )}</p>
                    ${
                      payload.buyerPhone
                        ? `<p style="margin:0 0 6px;font-size:14px;"><span style="color:#847B74;">Teléfono:</span> ${escapeHtml(
                            payload.buyerPhone
                          )}</p>`
                        : ''
                    }
                    <p style="margin:0 0 6px;font-size:14px;"><span style="color:#847B74;">Valor por número:</span> ${escapeHtml(
                      formatCop(payload.raffle.priceCents)
                    )}</p>
                    <p style="margin:0 0 6px;font-size:14px;"><span style="color:#847B74;">Lotería:</span> ${escapeHtml(
                      payload.raffle.lotteryName
                    )}</p>
                    <p style="margin:0 0 6px;font-size:14px;"><span style="color:#847B74;">Condición:</span> últimos ${
                      payload.raffle.winningDigits
                    } dígitos del resultado oficial</p>
                    <p style="margin:0 0 6px;font-size:14px;"><span style="color:#847B74;">Fecha de juego:</span> ${escapeHtml(
                      formatDateTime(payload.raffle.drawAt)
                    )}</p>
                    <p style="margin:0;font-size:14px;"><span style="color:#847B74;">Verificado el:</span> ${escapeHtml(
                      formatDateTime(payload.reservedAt)
                    )}</p>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px;font-size:12px;color:#847B74;">ID de reserva: ${escapeHtml(
                payload.orderId
              )}</p>
              <p style="margin:0;font-size:12px;color:#847B74;">
                Conserva este correo como respaldo. Los datos del titular y los números no se pueden modificar desde la web pública.
              </p>
              <p style="margin:16px 0 0;">
                <a href="${escapeHtml(payload.siteUrl)}/sorteos" style="display:inline-block;background:#C49F65;color:#FFFFFF;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:14px;font-weight:600;">Ver sorteos</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#24221F;padding:14px 24px;text-align:center;">
              <p style="margin:0;color:#BAB6B0;font-size:11px;">© Legión Bacatá Inter Bogotá</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildRaffleReservationEmailText(payload: RaffleReservationEmailPayload): string {
  const numbersLabel = payload.numberValues
    .map((n) => formatRaffleNumber(n, payload.raffle.totalNumbers))
    .join(', ');
  return [
    `Hola ${payload.buyerName},`,
    '',
    'Tu reserva de sorteo fue verificada por coordinación.',
    `Sorteo: ${payload.raffle.title}`,
    `Números: ${numbersLabel}`,
    `Lotería: ${payload.raffle.lotteryName} (últimos ${payload.raffle.winningDigits} dígitos)`,
    `Fecha de juego: ${formatDateTime(payload.raffle.drawAt)}`,
    `ID de reserva: ${payload.orderId}`,
    '',
    `Ver sorteos: ${payload.siteUrl}/sorteos`,
  ].join('\n');
}
