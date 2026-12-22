import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Button, Input, Spinner } from '../../components/atoms';
import { useAuth } from '../../context/AuthContext';
import { useRaffle, useRaffleNumbers, useSubmitRaffleOrder } from '../../hooks/useRaffles';
import { raffleService } from '../../services/raffleService';
import { formatRaffleNumber } from '../../constants/colombianLotteries';
import { formatCop } from '../../utils/formatCop';
import { downloadRaffleReservationReceiptPdf } from '../../utils/raffleReceiptPdf';
import type { RaffleNumberStatus, RaffleReservationReceipt } from '../../types';

function numberCellClass(
  status: RaffleNumberStatus,
  selected: boolean,
  receiptSelected: boolean,
  preReserved: boolean
): string {
  if (receiptSelected) return 'bg-emerald-600 text-white border-emerald-600';
  if (selected) return 'bg-primary-500 text-white border-primary-500';
  if (status === 'available' && preReserved) {
    return 'bg-sky-100 text-sky-900 border-sky-300 hover:border-sky-500 hover:bg-sky-200 cursor-pointer';
  }
  if (status === 'available') {
    return 'bg-white text-dark-900 border-dark-200 hover:border-primary-400 hover:bg-primary-50 cursor-pointer';
  }
  if (status === 'pending') return 'bg-amber-100 text-amber-900 border-amber-200 cursor-not-allowed';
  return 'bg-dark-800 text-white border-dark-700 hover:bg-dark-700 cursor-pointer';
}

export const RaffleDetail: React.FC = () => {
  const { raffleId } = useParams<{ raffleId: string }>();
  const { user } = useAuth();
  const raffleQ = useRaffle(raffleId);
  const numbersQ = useRaffleNumbers(raffleId);
  const submitOrder = useSubmitRaffleOrder();

  const [selected, setSelected] = useState<number[]>([]);
  const [buyerName, setBuyerName] = useState(user?.full_name ?? '');
  const [buyerEmail, setBuyerEmail] = useState(user?.email ?? '');
  const [buyerPhone, setBuyerPhone] = useState(user?.phone ?? '');
  const [paymentFile, setPaymentFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [receiptNumber, setReceiptNumber] = useState<number | null>(null);
  const [receiptEmail, setReceiptEmail] = useState(user?.email ?? '');
  const [receiptPreview, setReceiptPreview] = useState<RaffleReservationReceipt | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);

  const raffle = raffleQ.data;
  const numbers = numbersQ.data ?? [];
  const isOpen = raffle?.status === 'open' && new Date(raffle.draw_at).getTime() > Date.now();

  const totalDue = useMemo(() => {
    if (!raffle) return 0;
    return selected.length * raffle.price_cents;
  }, [raffle, selected.length]);

  const handleNumberClick = (value: number, status: RaffleNumberStatus) => {
    if (status === 'reserved') {
      setReceiptNumber(value);
      setReceiptPreview(null);
      setReceiptError(null);
      setSelected([]);
      return;
    }
    if (!isOpen || status !== 'available') return;
    setReceiptNumber(null);
    setReceiptPreview(null);
    setSelected((prev) =>
      prev.includes(value) ? prev.filter((n) => n !== value) : [...prev, value].sort((a, b) => a - b)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (!raffle) return;

    if (selected.length === 0) {
      setFormError('Selecciona al menos un número.');
      return;
    }
    if (!buyerName.trim() || !buyerEmail.trim()) {
      setFormError('Nombre y correo son obligatorios.');
      return;
    }
    if (!paymentFile) {
      setFormError('Adjunta el comprobante de pago (PDF o imagen).');
      return;
    }

    try {
      const path = await raffleService.uploadPaymentProof(raffle.id, paymentFile);
      await submitOrder.mutateAsync({
        raffleId: raffle.id,
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
        buyerPhone: buyerPhone.trim() || null,
        numberValues: selected,
        paymentStoragePath: path,
      });
      setSelected([]);
      setPaymentFile(null);
      setFormSuccess(
        'Solicitud enviada. Tus números quedan en verificación hasta que coordinación confirme el pago.'
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo enviar la solicitud.';
      setFormError(message);
    }
  };

  const handleLoadReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setReceiptError(null);
    setReceiptPreview(null);
    if (!raffle || receiptNumber === null) return;
    if (!receiptEmail.trim()) {
      setReceiptError('Indica el correo con el que hiciste la reserva.');
      return;
    }

    setReceiptBusy(true);
    try {
      const receipt = await raffleService.getReservationReceipt({
        raffleId: raffle.id,
        buyerEmail: receiptEmail.trim(),
        numberValue: receiptNumber,
      });
      setReceiptPreview(receipt);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se encontró una reserva verificada para esos datos.';
      setReceiptError(message);
    } finally {
      setReceiptBusy(false);
    }
  };

  const handleDownloadReceipt = async () => {
    if (!receiptPreview) return;
    setReceiptBusy(true);
    setReceiptError(null);
    try {
      await downloadRaffleReservationReceiptPdf(receiptPreview);
    } catch {
      setReceiptError('No se pudo generar el PDF del comprobante.');
    } finally {
      setReceiptBusy(false);
    }
  };

  if (raffleQ.isLoading || numbersQ.isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  if (raffleQ.isError || !raffle) {
    return (
      <div className="space-y-4">
        <Alert type="error" message="No se encontró el sorteo." />
        <Link to="/sorteos" className="text-primary-500 hover:text-primary-600 text-sm font-medium">
          ← Volver a sorteos
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-lg border border-dark-200 p-6 space-y-3">
        <Link to="/sorteos" className="text-sm text-primary-500 hover:text-primary-600">
          ← Todos los sorteos
        </Link>
        <h1 className="text-3xl font-bold text-dark-900">{raffle.title}</h1>
        {raffle.description?.trim() && <p className="text-dark-600">{raffle.description}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-dark-700">
          <p>
            <span className="text-dark-500">Valor por número: </span>
            {formatCop(raffle.price_cents)}
          </p>
          <p>
            <span className="text-dark-500">Lotería: </span>
            {raffle.lottery_name} · últimos {raffle.winning_digits} dígitos
          </p>
          <p>
            <span className="text-dark-500">Fecha de juego: </span>
            {new Date(raffle.draw_at).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' })}
          </p>
          <p>
            <span className="text-dark-500">Estado: </span>
            {isOpen ? 'Abierto' : raffle.status === 'open' ? 'Cerrado por fecha' : raffle.status}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-dark-600 pt-2">
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded border border-dark-200 bg-white" /> Disponible
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-sky-100 border border-sky-300" /> Pre-reservado (aún
            comprable con comprobante)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-amber-100 border border-amber-200" /> En verificación
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-dark-800 border border-dark-700" /> Reservado (tocar para
            comprobante)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-primary-500" /> Tu selección
          </span>
        </div>
      </div>

      <section className="bg-white rounded-lg border border-dark-200 p-4 sm:p-6">
        <h2 className="text-lg font-semibold text-dark-900 mb-4">Elige tus números</h2>
        <p className="text-sm text-dark-500 mb-4">
          Si tu número ya está reservado y verificado, selecciónalo para descargar tu comprobante oficial.
          Los números en azul claro están pre-reservados para venta; igual puedes elegirlos y
          comprarlos si adjuntas el comprobante. Coordinación verifica el pago.
        </p>
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(2.75rem, 1fr))' }}
        >
          {numbers.map((num) => {
            const isSelected = selected.includes(num.number_value);
            const isReceipt = receiptNumber === num.number_value;
            const canClick =
              num.status === 'reserved' || (isOpen && num.status === 'available');
            return (
              <button
                key={num.id}
                type="button"
                disabled={!canClick}
                onClick={() => handleNumberClick(num.number_value, num.status)}
                className={`rounded border text-xs font-semibold py-2 transition-colors ${numberCellClass(
                  num.status,
                  isSelected,
                  isReceipt,
                  Boolean(num.pre_reserved)
                )}`}
                aria-pressed={isSelected || isReceipt}
              >
                {formatRaffleNumber(num.number_value, raffle.total_numbers)}
              </button>
            );
          })}
        </div>
      </section>

      {receiptNumber !== null && (
        <section className="bg-white rounded-lg border border-emerald-200 p-6 space-y-4 max-w-xl">
          <h2 className="text-lg font-semibold text-dark-900">Comprobante de reserva</h2>
          <p className="text-sm text-dark-600">
            Número{' '}
            <strong>{formatRaffleNumber(receiptNumber, raffle.total_numbers)}</strong>. Confirma el correo
            con el que reservaste. El nombre y los datos del titular salen del registro verificado y no se
            pueden editar aquí.
          </p>
          {receiptError && <Alert type="error" message={receiptError} />}
          <form onSubmit={(e) => void handleLoadReceipt(e)} className="space-y-4">
            <Input
              label="Correo de la reserva"
              type="email"
              value={receiptEmail}
              onChange={(e) => setReceiptEmail(e.target.value)}
              required
              disabled={receiptBusy}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" size="sm" disabled={receiptBusy}>
                {receiptBusy && !receiptPreview ? 'Consultando…' : 'Verificar y mostrar datos'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={receiptBusy}
                onClick={() => {
                  setReceiptNumber(null);
                  setReceiptPreview(null);
                  setReceiptError(null);
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>

          {receiptPreview && (
            <div className="rounded-lg border border-dark-200 bg-dark-50/50 p-4 space-y-2 text-sm text-dark-800">
              <p>
                <span className="text-dark-500">Titular: </span>
                <strong>{receiptPreview.buyer_name}</strong>
              </p>
              <p>
                <span className="text-dark-500">Correo: </span>
                {receiptPreview.buyer_email}
              </p>
              {receiptPreview.buyer_phone && (
                <p>
                  <span className="text-dark-500">Teléfono: </span>
                  {receiptPreview.buyer_phone}
                </p>
              )}
              <p>
                <span className="text-dark-500">Números reservados: </span>
                {receiptPreview.number_values
                  .map((n) => formatRaffleNumber(n, raffle.total_numbers))
                  .join(', ')}
              </p>
              <p>
                <span className="text-dark-500">Lotería: </span>
                {receiptPreview.raffle.lottery_name} · últimos {receiptPreview.raffle.winning_digits}{' '}
                dígitos
              </p>
              <p>
                <span className="text-dark-500">Fecha de juego: </span>
                {new Date(receiptPreview.raffle.draw_at).toLocaleString('es-CO', {
                  dateStyle: 'long',
                  timeStyle: 'short',
                })}
              </p>
              <p>
                <span className="text-dark-500">Verificado el: </span>
                {new Date(receiptPreview.reserved_at).toLocaleString('es-CO')}
              </p>
              <p className="text-xs text-dark-500 pt-1">
                ID de reserva: {receiptPreview.order_id}
              </p>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={receiptBusy}
                onClick={() => void handleDownloadReceipt()}
              >
                {receiptBusy ? 'Generando PDF…' : 'Descargar comprobante PDF'}
              </Button>
            </div>
          )}
        </section>
      )}

      {isOpen && (
        <section className="bg-white rounded-lg border border-dark-200 p-6 space-y-4 max-w-xl">
          <h2 className="text-lg font-semibold text-dark-900">Reservar con comprobante</h2>
          <p className="text-sm text-dark-600 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2">
            Debes subir el comprobante del pago por Nequi al número{' '}
            <strong className="text-dark-900">3133867136</strong>.
          </p>
          <p className="text-sm text-dark-600">
            Seleccionados: <strong>{selected.length}</strong>
            {selected.length > 0 && (
              <>
                {' '}
                ({selected.map((n) => formatRaffleNumber(n, raffle.total_numbers)).join(', ')}) · Total:{' '}
                <strong>{formatCop(totalDue)}</strong>
              </>
            )}
          </p>
          {formError && <Alert type="error" message={formError} />}
          {formSuccess && <Alert type="success" message={formSuccess} />}
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <Input
              label="Nombre completo"
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              required
              disabled={submitOrder.isPending}
            />
            <Input
              label="Correo"
              type="email"
              value={buyerEmail}
              onChange={(e) => setBuyerEmail(e.target.value)}
              required
              disabled={submitOrder.isPending}
            />
            <Input
              label="Teléfono (opcional)"
              value={buyerPhone}
              onChange={(e) => setBuyerPhone(e.target.value)}
              disabled={submitOrder.isPending}
            />
            <div>
              <label htmlFor="raffle-payment" className="block text-sm font-medium text-dark-900 mb-1">
                Comprobante de pago (PDF o imagen, máx. 10 MB)
              </label>
              <input
                id="raffle-payment"
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="block w-full text-sm text-dark-600"
                disabled={submitOrder.isPending}
                onChange={(e) => setPaymentFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <Button type="submit" variant="primary" disabled={submitOrder.isPending || selected.length === 0}>
              {submitOrder.isPending ? (
                <span className="flex items-center gap-2">
                  <Spinner size="sm" /> Enviando…
                </span>
              ) : (
                'Enviar solicitud de reserva'
              )}
            </Button>
          </form>
        </section>
      )}
    </div>
  );
};
