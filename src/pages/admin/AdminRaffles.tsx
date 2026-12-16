import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Input, Select, Spinner, TextArea } from '../../components/atoms';
import {
  useCreateRaffle,
  usePublicRaffles,
  useRaffleOrders,
  useReviewRaffleOrder,
  useSetRaffleStatus,
} from '../../hooks/useRaffles';
import {
  COLOMBIAN_LOTTERY_OPTIONS,
  RAFFLE_TOTAL_NUMBER_OPTIONS,
  RAFFLE_WINNING_DIGITS_OPTIONS,
  formatRaffleNumber,
} from '../../constants/colombianLotteries';
import { raffleService } from '../../services/raffleService';
import { formatCop } from '../../utils/formatCop';
import type { Raffle } from '../../types';

function OrdersPanel({ raffle }: Readonly<{ raffle: Raffle }>) {
  const ordersQ = useRaffleOrders(raffle.id, true);
  const review = useReviewRaffleOrder();
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelSuccess, setPanelSuccess] = useState<string | null>(null);

  const pending = useMemo(
    () => (ordersQ.data ?? []).filter((o) => o.status === 'pending_verification'),
    [ordersQ.data]
  );

  const handleReview = async (orderId: string, approve: boolean) => {
    setPanelError(null);
    setPanelSuccess(null);
    try {
      await review.mutateAsync({
        orderId,
        approve,
        note: noteById[orderId]?.trim() || null,
        raffleId: raffle.id,
      });
      setPanelSuccess(approve ? 'Pago verificado: números reservados.' : 'Solicitud rechazada; números liberados.');
    } catch {
      setPanelError('No se pudo completar la verificación.');
    }
  };

  const openPayment = async (path: string | null) => {
    if (!path) return;
    const url = await raffleService.getPaymentSignedUrl(path);
    if (url) globalThis.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-3 border-t border-dark-100 pt-4">
      <h4 className="text-sm font-semibold text-dark-800">
        Solicitudes pendientes ({pending.length})
      </h4>
      {panelError && <Alert type="error" message={panelError} />}
      {panelSuccess && <Alert type="success" message={panelSuccess} />}
      {ordersQ.isLoading && <Spinner size="sm" />}
      {!ordersQ.isLoading && pending.length === 0 && (
        <p className="text-sm text-dark-500">No hay pagos por verificar.</p>
      )}
      {pending.map((order) => (
        <div key={order.id} className="rounded-lg border border-dark-200 bg-dark-50/40 p-4 space-y-2 text-sm">
          <p className="font-medium text-dark-900">
            {order.buyer_name} · {order.buyer_email}
            {order.buyer_phone ? ` · ${order.buyer_phone}` : ''}
          </p>
          <p className="text-dark-700">
            Números:{' '}
            {order.number_values.map((n) => formatRaffleNumber(n, raffle.total_numbers)).join(', ')}
          </p>
          <p className="text-dark-500">
            Enviado: {new Date(order.created_at).toLocaleString('es-CO')}
          </p>
          <div className="flex flex-wrap gap-2 items-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void openPayment(order.payment_storage_path)}
            >
              Ver comprobante
            </Button>
            <Input
              label="Nota (opcional)"
              value={noteById[order.id] ?? ''}
              onChange={(e) => setNoteById((prev) => ({ ...prev, [order.id]: e.target.value }))}
              disabled={review.isPending}
            />
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={review.isPending}
              onClick={() => void handleReview(order.id, true)}
            >
              Verificar y reservar
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={review.isPending}
              onClick={() => void handleReview(order.id, false)}
            >
              Rechazar
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

export const AdminRaffles: React.FC = () => {
  const rafflesQ = usePublicRaffles();
  const createRaffle = useCreateRaffle();
  const setStatus = useSetRaffleStatus();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [totalNumbers, setTotalNumbers] = useState('100');
  const [price, setPrice] = useState('');
  const [lottery, setLottery] = useState<string>(COLOMBIAN_LOTTERY_OPTIONS[0].value);
  const [digits, setDigits] = useState('2');
  const [drawAt, setDrawAt] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const priceCents = Number.parseInt(price.replace(/\D/g, ''), 10);
    if (!title.trim()) {
      setFormError('El título es obligatorio.');
      return;
    }
    if (!Number.isFinite(priceCents) || priceCents < 1) {
      setFormError('Indica un valor válido por número (COP).');
      return;
    }
    if (!drawAt) {
      setFormError('Indica la fecha y hora en que juega la lotería.');
      return;
    }

    try {
      await createRaffle.mutateAsync({
        title: title.trim(),
        description: description.trim() || null,
        totalNumbers: Number.parseInt(totalNumbers, 10),
        priceCents,
        lotteryName: lottery,
        winningDigits: Number.parseInt(digits, 10),
        drawAt: new Date(drawAt).toISOString(),
      });
      setTitle('');
      setDescription('');
      setPrice('');
      setFormSuccess('Sorteo creado. Ya está visible en la página pública.');
    } catch {
      setFormError('No se pudo crear el sorteo.');
    }
  };

  const raffles = rafflesQ.data ?? [];

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-dark-200 p-6">
        <Link to="/admin" className="text-sm text-primary-500 hover:text-primary-600">
          ← Panel de administración
        </Link>
        <h1 className="text-4xl font-bold text-dark-900 mt-2 mb-2">Sorteos</h1>
        <p className="text-dark-600">
          Programa sorteos con loterías locales de Colombia. El público elige números y sube el pago; tú
          verificas y reservas.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleCreate(e)}
        className="bg-white rounded-lg border border-dark-200 p-6 space-y-4 max-w-2xl"
      >
        <h2 className="text-xl font-semibold text-dark-900">Nuevo sorteo</h2>
        {formError && <Alert type="error" message={formError} />}
        {formSuccess && <Alert type="success" message={formSuccess} />}
        <Input
          label="Título"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          disabled={createRaffle.isPending}
        />
        <TextArea
          label="Descripción (opcional)"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={createRaffle.isPending}
        />
        <Select
          label="Cantidad de números"
          options={[...RAFFLE_TOTAL_NUMBER_OPTIONS]}
          value={totalNumbers}
          onChange={(e) => setTotalNumbers(e.target.value)}
          disabled={createRaffle.isPending}
        />
        <Input
          label="Valor por número (COP)"
          inputMode="numeric"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          required
          disabled={createRaffle.isPending}
        />
        <Select
          label="Lotería local"
          options={[...COLOMBIAN_LOTTERY_OPTIONS]}
          value={lottery}
          onChange={(e) => setLottery(e.target.value)}
          disabled={createRaffle.isPending}
        />
        <Select
          label="Dígitos ganadores"
          options={[...RAFFLE_WINNING_DIGITS_OPTIONS]}
          value={digits}
          onChange={(e) => setDigits(e.target.value)}
          disabled={createRaffle.isPending}
        />
        <Input
          label="Fecha y hora en que juega"
          type="datetime-local"
          value={drawAt}
          onChange={(e) => setDrawAt(e.target.value)}
          required
          disabled={createRaffle.isPending}
        />
        <Button type="submit" variant="primary" disabled={createRaffle.isPending}>
          {createRaffle.isPending ? 'Creando…' : 'Crear sorteo'}
        </Button>
      </form>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-dark-900">Sorteos activos / recientes</h2>
        {rafflesQ.isLoading && (
          <div className="flex justify-center py-10">
            <Spinner size="lg" />
          </div>
        )}
        {!rafflesQ.isLoading && raffles.length === 0 && (
          <p className="text-dark-500 text-sm">Aún no hay sorteos.</p>
        )}
        {raffles.map((raffle) => (
          <article key={raffle.id} className="bg-white rounded-lg border border-dark-200 p-6 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-dark-900">{raffle.title}</h3>
                <p className="text-sm text-dark-600">
                  {raffle.total_numbers} números · {formatCop(raffle.price_cents)} · {raffle.lottery_name} (
                  últimos {raffle.winning_digits}) ·{' '}
                  {new Date(raffle.draw_at).toLocaleString('es-CO')} · Estado: {raffle.status}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to={`/sorteos/${raffle.id}`}>
                  <Button type="button" variant="ghost" size="sm">
                    Ver público
                  </Button>
                </Link>
                {raffle.status === 'open' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={setStatus.isPending}
                    onClick={() => void setStatus.mutateAsync({ raffleId: raffle.id, status: 'closed' })}
                  >
                    Cerrar
                  </Button>
                )}
                {raffle.status === 'closed' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={setStatus.isPending}
                    onClick={() => void setStatus.mutateAsync({ raffleId: raffle.id, status: 'open' })}
                  >
                    Reabrir
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setExpandedId((id) => (id === raffle.id ? null : raffle.id))}
                >
                  {expandedId === raffle.id ? 'Ocultar pagos' : 'Verificar pagos'}
                </Button>
              </div>
            </div>
            {expandedId === raffle.id && <OrdersPanel raffle={raffle} />}
          </article>
        ))}
      </section>
    </div>
  );
};
