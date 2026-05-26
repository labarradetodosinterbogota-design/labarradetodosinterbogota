import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Input, Select, Spinner, TextArea } from '../../components/atoms';
import { FinanceInitiativeReceiptButton } from '../../components/molecules/FinanceInitiativeReceiptButton';
import {
  useCreateFinanceInitiative,
  useCreateFinanceInitiativeInflow,
  useCreateFinanceInitiativeOutflow,
  useDeleteFinanceInitiative,
  useDeleteFinanceInitiativeInflow,
  useDeleteFinanceInitiativeOutflow,
  useFinanceInitiativeDetails,
  useFinanceInitiativeMemberOptions,
  useUpdateFinanceInitiative,
  useUpdateFinanceInitiativeStatus,
  FINANCE_INITIATIVES_QUERY_KEY,
} from '../../hooks/useFinanceInitiatives';
import { useAuth } from '../../context/AuthContext';
import { isPrimaryCoordinatorUser } from '../../constants/primaryCoordinator';
import { financeInitiativeService } from '../../services/financeInitiativeService';
import { FINANCE_INITIATIVE_KIND_OPTIONS, FINANCE_INITIATIVE_KIND_LABELS } from '../../constants/financeInitiatives';
import { formatCop } from '../../utils/formatCop';
import { sanitizeGalleryFileName } from '../../utils/sanitizeGalleryFileName';
import {
  buildMembersById,
  inflowContributorLabel,
  initiativeBalance,
  sumInitiativeInflows,
  sumInitiativeOutflows,
} from '../../utils/financeInitiativeTotals';
import type { FinanceInitiativeDetail, FinanceInitiativeKind, FinanceInitiativeStatus } from '../../types';

function parseCopAmount(raw: string): number | null {
  const amount = Number.parseInt(raw.replace(/\D/g, ''), 10);
  if (!Number.isFinite(amount) || amount < 1) return null;
  return amount;
}

function InitiativeAdminPanel({
  initiative,
  membersById,
  memberOptions,
  createdBy,
  canEditInitiatives,
}: Readonly<{
  initiative: FinanceInitiativeDetail;
  membersById: ReadonlyMap<string, { id: string; full_name: string; member_id: string | null }>;
  memberOptions: { value: string; label: string }[];
  createdBy: string;
  canEditInitiatives: boolean;
}>) {
  const createInflow = useCreateFinanceInitiativeInflow();
  const createOutflow = useCreateFinanceInitiativeOutflow();
  const updateStatus = useUpdateFinanceInitiativeStatus();
  const updateInitiative = useUpdateFinanceInitiative();
  const deleteInitiative = useDeleteFinanceInitiative();
  const deleteInflow = useDeleteFinanceInitiativeInflow();
  const deleteOutflow = useDeleteFinanceInitiativeOutflow();
  const queryClient = useQueryClient();

  const [editTitle, setEditTitle] = useState(initiative.title);
  const [editKind, setEditKind] = useState<FinanceInitiativeKind>(initiative.kind);
  const [editDescription, setEditDescription] = useState(initiative.description ?? '');
  const [editStatus, setEditStatus] = useState<FinanceInitiativeStatus>(initiative.status);

  const [memberId, setMemberId] = useState('');
  const [externalName, setExternalName] = useState('');
  const [inflowAmount, setInflowAmount] = useState('');
  const [inflowDate, setInflowDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [inflowNotes, setInflowNotes] = useState('');

  const [outTitle, setOutTitle] = useState('');
  const [outDesc, setOutDesc] = useState('');
  const [outAmount, setOutAmount] = useState('');
  const [outDate, setOutDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [outFile, setOutFile] = useState<File | null>(null);

  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelSuccess, setPanelSuccess] = useState<string | null>(null);

  const isClosed = initiative.status === 'closed';
  const canRegisterOnInitiative = !isClosed || canEditInitiatives;

  const received = sumInitiativeInflows(initiative.inflows);
  const spent = sumInitiativeOutflows(initiative.outflows);
  const balance = initiativeBalance(initiative);
  const busy =
    createInflow.isPending ||
    createOutflow.isPending ||
    updateStatus.isPending ||
    updateInitiative.isPending ||
    deleteInitiative.isPending ||
    deleteInflow.isPending ||
    deleteOutflow.isPending;

  React.useEffect(() => {
    setEditTitle(initiative.title);
    setEditKind(initiative.kind);
    setEditDescription(initiative.description ?? '');
    setEditStatus(initiative.status);
  }, [initiative.id, initiative.title, initiative.kind, initiative.description, initiative.status]);

  const handleInflow = async (e: React.FormEvent) => {
    e.preventDefault();
    setPanelError(null);
    setPanelSuccess(null);

    const amountCents = parseCopAmount(inflowAmount);
    if (!amountCents) {
      setPanelError('Indica un monto válido para el aporte.');
      return;
    }
    if (!memberId && !externalName.trim()) {
      setPanelError('Selecciona un integrante o escribe el nombre del aportante.');
      return;
    }

    try {
      await createInflow.mutateAsync({
        initiativeId: initiative.id,
        memberUserId: memberId || null,
        contributorName: memberId ? null : externalName.trim(),
        amountCents,
        receivedAt: inflowDate,
        notes: inflowNotes.trim() || null,
        createdBy,
      });
      setInflowAmount('');
      setInflowNotes('');
      setExternalName('');
      setPanelSuccess('Aporte registrado.');
    } catch {
      setPanelError('No se pudo registrar el aporte.');
    }
  };

  const handleOutflow = async (e: React.FormEvent) => {
    e.preventDefault();
    setPanelError(null);
    setPanelSuccess(null);

    const amountCents = parseCopAmount(outAmount);
    if (!outTitle.trim()) {
      setPanelError('El concepto del gasto es obligatorio.');
      return;
    }
    if (!amountCents) {
      setPanelError('Indica un monto válido para el gasto.');
      return;
    }

    try {
      const outflow = await createOutflow.mutateAsync({
        initiativeId: initiative.id,
        title: outTitle,
        description: outDesc.trim() || null,
        amountCents,
        spentAt: outDate,
        createdBy,
      });

      if (outFile) {
        const safeName = sanitizeGalleryFileName(outFile.name);
        const path = await financeInitiativeService.uploadOutflowReceipt(
          initiative.id,
          outflow.id,
          outFile,
          safeName
        );
        await financeInitiativeService.updateOutflowReceiptPath(outflow.id, path);
      }

      void queryClient.invalidateQueries({ queryKey: [...FINANCE_INITIATIVES_QUERY_KEY] });

      setOutTitle('');
      setOutDesc('');
      setOutAmount('');
      setOutFile(null);
      setPanelSuccess('Gasto registrado.');
    } catch {
      setPanelError('No se pudo registrar el gasto.');
    }
  };

  const toggleStatus = async () => {
    setPanelError(null);
    setPanelSuccess(null);
    const next = initiative.status === 'active' ? 'closed' : 'active';
    try {
      await updateStatus.mutateAsync({ initiativeId: initiative.id, status: next });
      setPanelSuccess(next === 'closed' ? 'Iniciativa cerrada.' : 'Iniciativa reabierta.');
    } catch {
      setPanelError('No se pudo actualizar el estado.');
    }
  };

  const handleSaveInitiative = async (e: React.FormEvent) => {
    e.preventDefault();
    setPanelError(null);
    setPanelSuccess(null);
    if (!editTitle.trim()) {
      setPanelError('El título es obligatorio.');
      return;
    }
    try {
      await updateInitiative.mutateAsync({
        initiativeId: initiative.id,
        patch: {
          title: editTitle,
          kind: editKind,
          description: editDescription.trim() || null,
          status: editStatus,
        },
      });
      setPanelSuccess('Iniciativa actualizada.');
    } catch {
      setPanelError('No se pudo guardar los cambios de la iniciativa.');
    }
  };

  const handleDeleteInitiative = async () => {
    if (!globalThis.confirm('¿Eliminar esta iniciativa y todos sus aportes y gastos?')) return;
    setPanelError(null);
    setPanelSuccess(null);
    try {
      await deleteInitiative.mutateAsync(initiative.id);
    } catch {
      setPanelError('No se pudo eliminar la iniciativa.');
    }
  };

  const handleDeleteInflow = async (inflowId: string) => {
    if (!globalThis.confirm('¿Eliminar este aporte registrado?')) return;
    setPanelError(null);
    try {
      await deleteInflow.mutateAsync(inflowId);
      setPanelSuccess('Aporte eliminado.');
    } catch {
      setPanelError('No se pudo eliminar el aporte.');
    }
  };

  const handleDeleteOutflow = async (outflowId: string) => {
    if (!globalThis.confirm('¿Eliminar este gasto registrado?')) return;
    setPanelError(null);
    try {
      await deleteOutflow.mutateAsync(outflowId);
      setPanelSuccess('Gasto eliminado.');
    } catch {
      setPanelError('No se pudo eliminar el gasto.');
    }
  };

  return (
    <article className="rounded-xl border border-dark-200 bg-white p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-dark-900">{initiative.title}</h3>
          <p className="text-sm text-dark-500">
            {FINANCE_INITIATIVE_KIND_LABELS[initiative.kind]} ·{' '}
            {initiative.status === 'closed' ? 'Cerrada' : 'En curso'}
          </p>
          {initiative.description?.trim() && (
            <p className="text-sm text-dark-600 mt-2">{initiative.description}</p>
          )}
        </div>
        <div className="text-sm text-right space-y-1">
          <p>
            Recibido: <strong>{formatCop(received)}</strong>
          </p>
          <p>
            Invertido: <strong>{formatCop(spent)}</strong>
          </p>
          <p>
            Saldo: <strong className="text-primary-600">{formatCop(balance)}</strong>
          </p>
          {canEditInitiatives && (
            <Button type="button" variant="ghost" size="sm" onClick={() => void toggleStatus()} disabled={busy}>
              {initiative.status === 'active' ? 'Cerrar iniciativa' : 'Reabrir iniciativa'}
            </Button>
          )}
        </div>
      </div>

      {canEditInitiatives && (
        <form onSubmit={(e) => void handleSaveInitiative(e)} className="space-y-3 max-w-xl rounded-lg border border-amber-200 bg-amber-50/50 p-4">
          <h4 className="text-sm font-semibold text-dark-800">Editar iniciativa (coordinador principal)</h4>
          <Input label="Título" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required disabled={busy} />
          <Select
            label="Tipo"
            options={FINANCE_INITIATIVE_KIND_OPTIONS}
            value={editKind}
            onChange={(e) => setEditKind(e.target.value as FinanceInitiativeKind)}
            disabled={busy}
          />
          <TextArea
            label="Descripción"
            rows={2}
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            disabled={busy}
          />
          <Select
            label="Estado"
            options={[
              { value: 'active', label: 'En curso' },
              { value: 'closed', label: 'Cerrada' },
            ]}
            value={editStatus}
            onChange={(e) => setEditStatus(e.target.value as FinanceInitiativeStatus)}
            disabled={busy}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              Guardar cambios
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => void handleDeleteInitiative()} disabled={busy}>
              Eliminar iniciativa
            </Button>
          </div>
        </form>
      )}

      {panelError && <Alert type="error" message={panelError} />}
      {panelSuccess && <Alert type="success" message={panelSuccess} />}

      {isClosed && !canEditInitiatives && (
        <p className="text-sm text-dark-600 rounded-lg border border-dark-200 bg-dark-50 px-4 py-3">
          Esta iniciativa está cerrada. Solo el coordinador principal puede editarla, eliminarla o agregar
          movimientos.
        </p>
      )}

      {initiative.inflows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-dark-100">
          <table className="w-full text-sm">
            <thead className="bg-dark-50 text-dark-600 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Fecha</th>
                <th className="px-3 py-2 font-medium">Aportante</th>
                <th className="px-3 py-2 font-medium">Monto</th>
                {canEditInitiatives && <th className="px-3 py-2 font-medium"> </th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-100">
              {initiative.inflows.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-2">{new Date(row.received_at).toLocaleDateString('es-CO')}</td>
                  <td className="px-3 py-2">{inflowContributorLabel(row, membersById)}</td>
                  <td className="px-3 py-2 font-medium">{formatCop(row.amount_cents)}</td>
                  {canEditInitiatives && (
                    <td className="px-3 py-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDeleteInflow(row.id)}
                        disabled={busy}
                      >
                        Eliminar
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canRegisterOnInitiative && (
      <form onSubmit={(e) => void handleInflow(e)} className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 max-w-4xl">
        <h4 className="md:col-span-2 lg:col-span-3 text-sm font-semibold text-dark-800">Registrar aporte recibido</h4>
        <Select
          label="Integrante"
          placeholder="Seleccionar integrante"
          options={memberOptions}
          value={memberId}
          onChange={(e) => setMemberId(e.target.value)}
          disabled={busy}
        />
        <Input
          label="O nombre (si no es integrante)"
          value={externalName}
          onChange={(e) => setExternalName(e.target.value)}
          disabled={busy || Boolean(memberId)}
        />
        <Input
          label="Monto (COP)"
          inputMode="numeric"
          value={inflowAmount}
          onChange={(e) => setInflowAmount(e.target.value)}
          required
          disabled={busy}
        />
        <Input
          label="Fecha"
          type="date"
          value={inflowDate}
          onChange={(e) => setInflowDate(e.target.value)}
          disabled={busy}
        />
        <Input
          label="Notas (opcional)"
          value={inflowNotes}
          onChange={(e) => setInflowNotes(e.target.value)}
          disabled={busy}
        />
        <div className="flex items-end">
          <Button type="submit" variant="primary" size="sm" disabled={busy}>
            {createInflow.isPending ? 'Guardando…' : 'Agregar aporte'}
          </Button>
        </div>
      </form>
      )}

      {initiative.outflows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-dark-100">
          <table className="w-full text-sm">
            <thead className="bg-dark-50 text-dark-600 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Fecha</th>
                <th className="px-3 py-2 font-medium">Concepto</th>
                <th className="px-3 py-2 font-medium">Monto</th>
                <th className="px-3 py-2 font-medium">Factura</th>
                {canEditInitiatives && <th className="px-3 py-2 font-medium"> </th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-100">
              {initiative.outflows.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-2">{new Date(row.spent_at).toLocaleDateString('es-CO')}</td>
                  <td className="px-3 py-2">{row.title}</td>
                  <td className="px-3 py-2 font-medium">{formatCop(row.amount_cents)}</td>
                  <td className="px-3 py-2">
                    {row.receipt_storage_path ? (
                      <FinanceInitiativeReceiptButton storagePath={row.receipt_storage_path} />
                    ) : (
                      '—'
                    )}
                  </td>
                  {canEditInitiatives && (
                    <td className="px-3 py-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDeleteOutflow(row.id)}
                        disabled={busy}
                      >
                        Eliminar
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canRegisterOnInitiative && (
      <form onSubmit={(e) => void handleOutflow(e)} className="space-y-3 max-w-xl">
        <h4 className="text-sm font-semibold text-dark-800">Registrar inversión / gasto</h4>
        <Input
          label="Concepto"
          value={outTitle}
          onChange={(e) => setOutTitle(e.target.value)}
          required
          disabled={busy}
        />
        <TextArea
          label="Descripción (opcional)"
          rows={2}
          value={outDesc}
          onChange={(e) => setOutDesc(e.target.value)}
          disabled={busy}
        />
        <Input
          label="Monto (COP)"
          inputMode="numeric"
          value={outAmount}
          onChange={(e) => setOutAmount(e.target.value)}
          required
          disabled={busy}
        />
        <Input
          label="Fecha"
          type="date"
          value={outDate}
          onChange={(e) => setOutDate(e.target.value)}
          disabled={busy}
        />
        <div>
          <label htmlFor={`receipt-${initiative.id}`} className="block text-sm font-medium text-dark-900 mb-1">
            Factura / comprobante (opcional, máx. 10 MB)
          </label>
          <input
            id={`receipt-${initiative.id}`}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className="block w-full text-sm text-dark-600"
            disabled={busy}
            onChange={(e) => setOutFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <Button type="submit" variant="primary" size="sm" disabled={busy}>
          {createOutflow.isPending ? (
            <span className="flex items-center gap-2">
              <Spinner size="sm" /> Guardando…
            </span>
          ) : (
            'Agregar gasto'
          )}
        </Button>
      </form>
      )}
    </article>
  );
}

export const AdminFinanceInitiatives: React.FC = () => {
  const { user } = useAuth();
  const canEditInitiatives = isPrimaryCoordinatorUser(user);
  const initiativesQ = useFinanceInitiativeDetails();
  const membersQ = useFinanceInitiativeMemberOptions();
  const createInitiative = useCreateFinanceInitiative();

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<FinanceInitiativeKind>('recibimiento');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const memberOptions = useMemo(
    () =>
      (membersQ.data ?? []).map((m) => ({
        value: m.id,
        label: m.member_id ? `${m.full_name} (${m.member_id})` : m.full_name,
      })),
    [membersQ.data]
  );

  const membersById = useMemo(() => buildMembersById(membersQ.data ?? []), [membersQ.data]);

  const handleCreateInitiative = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (!user?.id) return;
    if (!title.trim()) {
      setFormError('El título de la iniciativa es obligatorio.');
      return;
    }
    try {
      await createInitiative.mutateAsync({
        title,
        kind,
        description: description.trim() || null,
        createdBy: user.id,
      });
      setTitle('');
      setDescription('');
      setKind('recibimiento');
      setFormSuccess('Iniciativa creada. Registra aportes y gastos abajo.');
    } catch {
      setFormError('No se pudo crear la iniciativa.');
    }
  };

  const initiatives = initiativesQ.data ?? [];
  const loading = initiativesQ.isLoading;

  return (
    <div className="max-w-5xl mx-auto space-y-8 py-6 px-4">
      <div>
        <Link to="/admin" className="text-sm text-primary-500 hover:text-primary-600">
          ← Panel de administración
        </Link>
        <h1 className="text-2xl font-bold text-dark-900 mt-2">Iniciativas de recaudación</h1>
        <p className="text-dark-600 mt-1">
          Cualquier coordinador puede registrar iniciativas, aportes y gastos. Solo el coordinador principal
          puede editar o eliminar registros existentes. Los integrantes activos ven el detalle en{' '}
          <Link to="/contribute" className="text-primary-500 hover:text-primary-600 font-medium">
            Finanzas
          </Link>
          .
        </p>
      </div>

      <section className="rounded-xl border border-primary-200 bg-primary-50/40 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-dark-900">Nueva iniciativa</h2>
        {formError && <Alert type="error" message={formError} />}
        {formSuccess && <Alert type="success" message={formSuccess} />}
        <form onSubmit={(e) => void handleCreateInitiative(e)} className="space-y-4 max-w-xl">
          <Input
            label="Título"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            disabled={createInitiative.isPending}
          />
          <Select
            label="Tipo"
            options={FINANCE_INITIATIVE_KIND_OPTIONS}
            value={kind}
            onChange={(e) => setKind(e.target.value as FinanceInitiativeKind)}
            disabled={createInitiative.isPending}
          />
          <TextArea
            label="Descripción (opcional)"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={createInitiative.isPending}
          />
          <Button type="submit" variant="primary" disabled={createInitiative.isPending}>
            {createInitiative.isPending ? 'Creando…' : 'Crear iniciativa'}
          </Button>
        </form>
      </section>

      {loading && (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      )}

      {!loading && initiatives.length === 0 && (
        <p className="text-dark-500 text-sm">Crea una iniciativa para empezar a registrar aportes y gastos.</p>
      )}

      {!loading &&
        user?.id &&
        initiatives.map((initiative) => (
          <InitiativeAdminPanel
            key={initiative.id}
            initiative={initiative}
            membersById={membersById}
            memberOptions={memberOptions}
            createdBy={user.id}
            canEditInitiatives={canEditInitiatives}
          />
        ))}
    </div>
  );
};
