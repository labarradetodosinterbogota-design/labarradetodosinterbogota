import { BAR_OFFICIAL_NAME } from '../constants/brand';
import { formatRaffleNumber } from '../constants/colombianLotteries';
import { formatCop } from './formatCop';
import type { RaffleReservationReceipt } from '../types';

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' });
}

/** Genera PDF de solo lectura con datos ya validados por el servidor. */
export async function downloadRaffleReservationReceiptPdf(
  receipt: RaffleReservationReceipt
): Promise<void> {
  const { default: JsPdf } = await import('jspdf');
  const doc = new JsPdf({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const raffle = receipt.raffle;
  const numbersLabel = receipt.number_values
    .map((n) => formatRaffleNumber(n, raffle.total_numbers))
    .join(', ');
  const requested = formatRaffleNumber(receipt.requested_number, raffle.total_numbers);
  const issuedAt = new Date().toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' });

  doc.setFillColor(20, 22, 30);
  doc.rect(0, 0, 210, 36, 'F');
  doc.setTextColor(252, 211, 77);
  doc.setFontSize(14);
  doc.text(BAR_OFFICIAL_NAME, 16, 16);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.text('Comprobante de reserva de sorteo', 16, 24);
  doc.setFontSize(8);
  doc.setTextColor(200, 200, 200);
  doc.text('Documento de solo lectura · Datos oficiales del sistema', 16, 31);

  let y = 48;
  doc.setTextColor(28, 33, 43);
  doc.setFontSize(13);
  doc.text(raffle.title, 16, y);
  y += 8;

  doc.setFontSize(10);
  const lines: string[] = [
    `Número consultado: ${requested}`,
    `Números reservados en esta solicitud: ${numbersLabel}`,
    `Titular (no modificable): ${receipt.buyer_name}`,
    `Correo: ${receipt.buyer_email}`,
    receipt.buyer_phone ? `Teléfono: ${receipt.buyer_phone}` : '',
    `Valor por número: ${formatCop(raffle.price_cents)}`,
    `Lotería: ${raffle.lottery_name}`,
    `Condición de premio: últimos ${raffle.winning_digits} dígitos del resultado oficial`,
    `Fecha de juego: ${formatDateTime(raffle.draw_at)}`,
    `Reserva verificada el: ${formatDateTime(receipt.reserved_at)}`,
    `Solicitud creada el: ${formatDateTime(receipt.created_at)}`,
    `ID de reserva: ${receipt.order_id}`,
    `ID de sorteo: ${raffle.id}`,
  ].filter(Boolean);

  for (const line of lines) {
    doc.text(line, 16, y, { maxWidth: 178 });
    y += 7;
  }

  if (raffle.description?.trim()) {
    y += 2;
    doc.setFontSize(9);
    doc.setTextColor(90, 100, 120);
    doc.text('Descripción / condiciones del sorteo:', 16, y);
    y += 6;
    const descLines = doc.splitTextToSize(raffle.description.trim(), 178);
    doc.text(descLines, 16, y);
    y += descLines.length * 5 + 4;
  }

  y += 4;
  doc.setDrawColor(220, 225, 235);
  doc.line(16, y, 194, y);
  y += 8;
  doc.setFontSize(8);
  doc.setTextColor(90, 100, 120);
  const disclaimer = doc.splitTextToSize(
    'Este comprobante refleja únicamente la información registrada y verificada por coordinación. ' +
      'El nombre del titular, el correo y los números reservados no pueden alterarse desde la página pública. ' +
      'Conserve este PDF como respaldo. El resultado del sorteo se define con la lotería y los dígitos indicados.',
    178
  );
  doc.text(disclaimer, 16, y);
  y += disclaimer.length * 4 + 8;
  doc.text(`Emitido desde la web oficial: ${issuedAt}`, 16, y);

  const fileName = `comprobante-sorteo-${requested}-${receipt.order_id.slice(0, 8)}.pdf`;
  doc.save(fileName);
}
