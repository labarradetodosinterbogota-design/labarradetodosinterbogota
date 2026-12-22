import React, { useMemo, useState } from 'react';
import { Alert, Button, Input, Select, Spinner } from '../atoms';
import {
  useAssignRaffleNumbersToSeller,
  useRaffleNumbers,
  useRaffleSellerAssignments,
  useRaffleSellerCandidates,
  useReleaseRaffleSellerAssignment,
} from '../../hooks/useRaffles';
import { formatRaffleNumber } from '../../constants/colombianLotteries';
import type { Raffle, RaffleNumberStatus } from '../../types';

type SellerMode = 'member' | 'guest';

function assignmentCellClass(
  status: RaffleNumberStatus,
  selected: boolean,
  assigned: boolean
): string {
  if (selected) return 'bg-primary-500 text-white border-primary-500';
  if (status === 'pending') return 'bg-amber-100 text-amber-900 border-amber-200 cursor-not-allowed';
  if (status === 'reserved') return 'bg-dark-800 text-white border-dark-700 cursor-not-allowed';
  if (assigned) return 'bg-sky-100 text-sky-900 border-sky-300 cursor-not-allowed';
  return 'bg-white text-dark-900 border-dark-200 hover:border-primary-400 hover:bg-primary-50 cursor-pointer';
}

export const RaffleSellerAssignmentPanel: React.FC<{ raffle: Raffle }> = ({ raffle }) => {
  const numbersQ = useRaffleNumbers(raffle.id);
  const sellersQ = useRaffleSellerCandidates(true);
  const assignmentsQ = useRaffleSellerAssignments(raffle.id, true);
  const assign = useAssignRaffleNumbersToSeller();
  const release = useReleaseRaffleSellerAssignment();

  const [sellerMode, setSellerMode] = useState<SellerMode>('member');
  const [sellerId, setSellerId] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [note, setNote] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const assignedValues = useMemo(() => {
    const values = new Set<number>();
    for (const assignment of assignmentsQ.data ?? []) {
      for (const value of assignment.number_values) values.add(value);
    }
    return values;
  }, [assignmentsQ.data]);

  const sellerOptions = useMemo(
    () =>
      (sellersQ.data ?? []).map((seller) => ({
        value: seller.id,
        label: `${seller.full_name} · ${seller.member_id}`,
      })),
    [sellersQ.data]
  );

  const busy = assign.isPending || release.isPending;
  const canAssign = raffle.status !== 'drawn';

  const toggleNumber = (value: number, status: RaffleNumberStatus) => {
    if (!canAssign || status !== 'available' || assignedValues.has(value) || busy) return;
    setSelected((prev) =>
      prev.includes(value) ? prev.filter((n) => n !== value) : [...prev, value].sort((a, b) => a - b)
    );
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (selected.length === 0) {
      setError('Selecciona al menos un número disponible.');
      return;
    }

    const selectedMember = (sellersQ.data ?? []).find((seller) => seller.id === sellerId);

    if (sellerMode === 'member') {
      if (!selectedMember) {
        setError('Elige el integrante activo que venderá los números.');
        return;
      }
    } else if (!guestName.trim() || !guestEmail.trim()) {
      setError('Nombre y correo son obligatorios, igual que en una reserva.');
      return;
    }

    try {
      await assign.mutateAsync({
        raffleId: raffle.id,
        sellerUserId: sellerMode === 'member' ? selectedMember?.id ?? null : null,
        sellerName: sellerMode === 'member' ? selectedMember?.full_name ?? '' : guestName.trim(),
        sellerEmail: sellerMode === 'member' ? selectedMember?.email ?? '' : guestEmail.trim(),
        sellerPhone: sellerMode === 'guest' ? guestPhone.trim() || null : null,
        numberValues: selected,
        note: note.trim() || null,
      });
      setSelected([]);
      setNote('');
      setGuestName('');
      setGuestEmail('');
      setGuestPhone('');
      setSuccess(
        'Pre-reserva creada. En público esos números se ven distintos y aún se pueden comprar con comprobante.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo asignar los números.');
    }
  };

  const handleRelease = async (assignmentId: string) => {
    if (
      !globalThis.confirm(
        '¿Liberar esta pre-reserva? Los números seguirán disponibles para compra pública.'
      )
    ) {
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await release.mutateAsync({ assignmentId, raffleId: raffle.id });
      setSuccess('Pre-reserva liberada.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo liberar la asignación.');
    }
  };

  return (
    <div className="space-y-4 border-t border-sky-200 pt-4">
      <h4 className="text-sm font-semibold text-dark-800">Reserva previa para vendedores</h4>
      <p className="text-xs text-dark-500">
        Asigna números a un integrante activo o a cualquier persona, como en una reserva. En público
        se ven de otro color, pero otra persona puede comprarlos si adjunta comprobante.
      </p>
      {error && <Alert type="error" message={error} />}
      {success && <Alert type="success" message={success} />}

      <form onSubmit={(e) => void handleAssign(e)} className="space-y-3">
        <Select
          label="Tipo de vendedor"
          options={[
            { value: 'member', label: 'Integrante activo' },
            { value: 'guest', label: 'Persona sin cuenta' },
          ]}
          value={sellerMode}
          onChange={(e) => setSellerMode(e.target.value as SellerMode)}
          disabled={busy || !canAssign}
        />

        {sellerMode === 'member' &&
          (sellersQ.isLoading ? (
            <Spinner size="sm" />
          ) : (
            <Select
              label="Vendedor (integrante activo)"
              placeholder="Selecciona un integrante"
              options={sellerOptions}
              value={sellerId}
              onChange={(e) => setSellerId(e.target.value)}
              disabled={busy || !canAssign}
              required
            />
          ))}

        {sellerMode === 'guest' && (
          <>
            <Input
              label="Nombre completo"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              required
              disabled={busy || !canAssign}
            />
            <Input
              label="Correo"
              type="email"
              value={guestEmail}
              onChange={(e) => setGuestEmail(e.target.value)}
              required
              disabled={busy || !canAssign}
            />
            <Input
              label="Teléfono (opcional)"
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              disabled={busy || !canAssign}
            />
          </>
        )}

        <Input
          label="Nota (opcional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={busy || !canAssign}
        />
        <p className="text-xs text-dark-600">
          Seleccionados: <strong>{selected.length}</strong>
          {selected.length > 0 && (
            <> ({selected.map((n) => formatRaffleNumber(n, raffle.total_numbers)).join(', ')})</>
          )}
        </p>
        <div className="flex flex-wrap gap-3 text-xs text-dark-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded border border-dark-200 bg-white" /> Disponible
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-sky-100 border border-sky-300" /> Pre-reservado
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-amber-100 border border-amber-200" /> En verificación
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded bg-dark-800" /> Reservado
          </span>
        </div>
        {numbersQ.isLoading && <Spinner size="sm" />}
        <div
          className="grid gap-1.5 max-h-56 overflow-y-auto rounded-lg border border-dark-100 p-2"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(2.75rem, 1fr))' }}
        >
          {(numbersQ.data ?? []).map((num) => {
            const assigned = assignedValues.has(num.number_value) || Boolean(num.pre_reserved);
            const isSelected = selected.includes(num.number_value);
            const canClick = canAssign && num.status === 'available' && !assigned && !busy;
            return (
              <button
                key={num.id}
                type="button"
                disabled={!canClick}
                onClick={() => toggleNumber(num.number_value, num.status)}
                className={`rounded border text-xs font-semibold py-2 transition-colors ${assignmentCellClass(
                  num.status,
                  isSelected,
                  assigned
                )}`}
                aria-pressed={isSelected}
              >
                {formatRaffleNumber(num.number_value, raffle.total_numbers)}
              </button>
            );
          })}
        </div>
        <Button type="submit" variant="primary" size="sm" disabled={busy || !canAssign}>
          {assign.isPending ? 'Asignando…' : 'Crear pre-reserva'}
        </Button>
      </form>

      <div className="space-y-2">
        <p className="text-xs font-medium text-dark-600">Pre-reservas activas</p>
        {assignmentsQ.isLoading && <Spinner size="sm" />}
        {!assignmentsQ.isLoading && (assignmentsQ.data ?? []).length === 0 && (
          <p className="text-sm text-dark-500">No hay números en pre-reserva.</p>
        )}
        {(assignmentsQ.data ?? []).map((assignment) => (
          <div
            key={assignment.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dark-200 bg-white px-3 py-2 text-sm"
          >
            <div>
              <p className="font-medium text-dark-900">
                {assignment.seller_name}
                {assignment.seller_email ? ` · ${assignment.seller_email}` : ''}
                {assignment.seller_phone ? ` · ${assignment.seller_phone}` : ''}
              </p>
              <p className="text-dark-600">
                {assignment.number_values
                  .map((n) => formatRaffleNumber(n, raffle.total_numbers))
                  .join(', ') || 'Sin números pendientes'}
              </p>
              {assignment.note && <p className="text-xs text-dark-500">{assignment.note}</p>}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void handleRelease(assignment.id)}
            >
              Liberar
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
};
