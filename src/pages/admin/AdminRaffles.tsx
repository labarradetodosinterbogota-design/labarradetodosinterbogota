import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Input, Select, Spinner, TextArea } from '../../components/atoms';
import {
  useCreateRaffle,
  useDeleteRaffle,
  usePublicRaffles,
  useRaffleOrders,
  useReviewRaffleOrder,
  useSetRaffleStatus,
  useUpdateRaffleDetails,
} from '../../hooks/useRaffles';
import {
  COLOMBIAN_LOTTERY_OPTIONS,
  RAFFLE_TOTAL_NUMBER_OPTIONS,
  RAFFLE_WINNING_DIGITS_OPTIONS,
  formatRaffleNumber,
} from '../../constants/colombianLotteries';
import { raffleService } from '../../services/raffleService';
import { formatCop } from '../../utils/formatCop';
import { formatColombiaDateTime } from '../../utils/formatColombiaDateTime';
import { RaffleSellerAssignmentPanel } from '../../components/molecules/RaffleSellerAssignmentPanel';
import type { Raffle } from '../../types';

function toDatetimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const tzOffsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - tzOffsetMs).toISOString().slice(0, 16);
}

function EditRafflePanel({
  raffle,
  onClose,
}: Readonly<{ raffle: Raffle; onClose: () => void }>) {
  const updateRaffle = useUpdateRaffleDetails();
  const deleteRaffle = useDeleteRaffle();

  const [title, setTitle] = useState(raffle.title);
  const [description, setDescription] = useState(raffle.description ?? '');
  const [price, setPrice] = useState(String(raffle.price_cents));
  const [lottery, setLottery] = useState(raffle.lottery_name);
  const [digits, setDigits] = useState(String(raffle.winning_digits));
  const [drawAt, setDrawAt] = useState(() => toDatetimeLocalValue(raffle.draw_at));
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const busy = updateRaffle.isPending || deleteRaffle.isPending;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const priceCents = Number.parseInt(price.replace(/\D/g, ''), 10);
    if (!title.trim()) {
      setError('El título es obligatorio.');
      return;
    }
    if (!Number.isFinite(priceCents) || priceCents < 1) {
      setError('Indica un valor válido por número (COP).');
      return;
    }
    if (!drawAt) {
      setError('Indica la fecha y hora del sorteo.');
      return;
    }

    try {
      await updateRaffle.mutateAsync({
        raffleId: raffle.id,
        title: title.trim(),
        description: description.trim() || null,
        priceCents,
        lotteryName: lottery,
        winningDigits: Number.parseInt(digits, 10),
        drawAt: new Date(drawAt).toISOString(),
      });
      setSuccess('Sorteo actualizado.');
    } catch {
      setError('No se pudo guardar los cambios.');
    }
  };

  const handleDelete = async () => {
    if (
      !globalThis.confirm(
        '¿Eliminar este sorteo? Se borrarán números, solicitudes y comprobantes asociados. Esta acción no se puede deshacer.'
      )
    ) {
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await deleteRaffle.mutateAsync(raffle.id);
      onClose();
    } catch {
      setError('No se pudo eliminar el sorteo.');
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="space-y-3 border-t border-amber-200 bg-amber-50/40 rounded-lg p-4 mt-2"
    >
      <h4 className="text-sm font-semibold text-dark-800">
        Editar sorteo (solo coordinación)
      </h4>
      <p className="text-xs text-dark-500">
        Cantidad de números: {raffle.total_numbers} (no editable para no afectar reservas ya hechas).
      </p>
      {error && <Alert type="error" message={error} />}
      {success && <Alert type="success" message={success} />}
      <Input label="Título" value={title} onChange={(e) => setTitle(e.target.value)} required disabled={busy} />
      <TextArea
        label="Descripción"
        rows={2}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        disabled={busy}
      />
      <Input
        label="Valor por número (COP)"
        inputMode="numeric"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        required
        disabled={busy}
      />
      <Select
        label="Lotería local"
        options={[...COLOMBIAN_LOTTERY_OPTIONS]}
        value={lottery}
        onChange={(e) => setLottery(e.target.value)}
        disabled={busy}
      />
      <Select
        label="Dígitos ganadores"
        options={[...RAFFLE_WINNING_DIGITS_OPTIONS]}
        value={digits}
        onChange={(e) => setDigits(e.target.value)}
        disabled={busy}
      />
      <Input
        label="Fecha y hora en que juega"
        type="datetime-local"
        value={drawAt}
        onChange={(e) => setDrawAt(e.target.value)}
        required
        disabled={busy}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={busy}>
          {updateRaffle.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>
          Cancelar
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void handleDelete()}>
          {deleteRaffle.isPending ? 'Eliminando…' : 'Eliminar sorteo'}
        </Button>
      </div>
    </form>
  );
}

function SendReservationEmailPanel({ raffle }: Readonly<{ raffle: Raffle }>) {
  const ordersQ = useRaffleOrders(raffle.id, true);
  const [numberRaw, setNumberRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const reservedOrders = useMemo(
    () => (ordersQ.data ?? []).filter((o) => o.status === 'reserved'),
    [ordersQ.data]
  );

  const sendForNumber = async (numberValue: number) => {
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const result = await raffleService.sendReservationEmail({
        raffleId: raffle.id,
        numberValue,
      });
      setSuccess(
        `Correo enviado a ${result.to} · números ${result.numberValues
          .map((n) => formatRaffleNumber(n, raffle.total_numbers))
          .join(', ')}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el correo.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(numberRaw.replace(/\D/g, ''), 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError('Indica un número de sorteo válido.');
      return;
    }
    await sendForNumber(parsed);
  };

  return (
    <div className="space-y-3 border-t border-primary-200 pt-4">
      <h4 className="text-sm font-semibold text-dark-800">Enviar correo de reserva (solo coordinación)</h4>
      <p className="text-xs text-dark-500">
        Elige un número ya verificado. Se envía al correo con el que el usuario reservó, desde el correo
        oficial del grupo (SMTP), con detalle del sorteo y escudo institucional.
      </p>
      {error && <Alert type="error" message={error} />}
      {success && <Alert type="success" message={success} />}
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-wrap items-end gap-2 max-w-md">
        <Input
          label="Número reservado"
          inputMode="numeric"
          value={numberRaw}
          onChange={(e) => setNumberRaw(e.target.value)}
          disabled={busy}
          placeholder={raffle.total_numbers <= 100 ? '00' : '000'}
        />
        <Button type="submit" variant="primary" size="sm" disabled={busy}>
          {busy ? 'Enviando…' : 'Enviar correo'}
        </Button>
      </form>
      {reservedOrders.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-dark-600">Reservas verificadas</p>
          {reservedOrders.map((order) => (
            <div
              key={order.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dark-200 bg-white px-3 py-2 text-sm"
            >
              <div>
                <p className="font-medium text-dark-900">
                  {order.buyer_name} · {order.buyer_email}
                </p>
                <p className="text-dark-600">
                  {order.number_values.map((n) => formatRaffleNumber(n, raffle.total_numbers)).join(', ')}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy || order.number_values.length === 0}
                onClick={() => void sendForNumber(order.number_values[0])}
              >
                Enviar correo
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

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
      <p className="text-xs text-dark-500">
        Si el número estaba asignado a un vendedor, verificar el comprobante lo reserva para quien pagó.
      </p>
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [emailPanelId, setEmailPanelId] = useState<string | null>(null);
  const [assignPanelId, setAssignPanelId] = useState<string | null>(null);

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
          Programa, edita o elimina sorteos (solo coordinación). El público y los integrantes normales solo
          ven la página de Sorteos para elegir números; no pueden editar ni borrar.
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
                  {formatColombiaDateTime(raffle.draw_at)} · Estado: {raffle.status}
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
                  onClick={() => {
                    setEditingId((id) => (id === raffle.id ? null : raffle.id));
                    setExpandedId(null);
                    setEmailPanelId(null);
                    setAssignPanelId(null);
                  }}
                >
                  {editingId === raffle.id ? 'Cerrar edición' : 'Editar / eliminar'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setExpandedId((id) => (id === raffle.id ? null : raffle.id));
                    setEditingId(null);
                    setEmailPanelId(null);
                    setAssignPanelId(null);
                  }}
                >
                  {expandedId === raffle.id ? 'Ocultar pagos' : 'Verificar pagos'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAssignPanelId((id) => (id === raffle.id ? null : raffle.id));
                    setEditingId(null);
                    setExpandedId(null);
                    setEmailPanelId(null);
                  }}
                >
                  {assignPanelId === raffle.id ? 'Cerrar asignación' : 'Asignar vendedores'}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setEmailPanelId((id) => (id === raffle.id ? null : raffle.id));
                    setEditingId(null);
                    setExpandedId(null);
                    setAssignPanelId(null);
                  }}
                >
                  {emailPanelId === raffle.id ? 'Cerrar correos' : 'Enviar correo'}
                </Button>
              </div>
            </div>
            {editingId === raffle.id && (
              <EditRafflePanel raffle={raffle} onClose={() => setEditingId(null)} />
            )}
            {expandedId === raffle.id && <OrdersPanel raffle={raffle} />}
            {assignPanelId === raffle.id && <RaffleSellerAssignmentPanel raffle={raffle} />}
            {emailPanelId === raffle.id && <SendReservationEmailPanel raffle={raffle} />}
          </article>
        ))}
      </section>
    </div>
  );
};
