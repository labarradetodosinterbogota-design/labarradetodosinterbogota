import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Spinner } from '../atoms';
import { FinanceInitiativeReceiptButton } from './FinanceInitiativeReceiptButton';
import { useFinanceInitiativeDetails, useFinanceInitiativeMemberOptions } from '../../hooks/useFinanceInitiatives';
import { FINANCE_INITIATIVE_KIND_LABELS } from '../../constants/financeInitiatives';
import { formatCop } from '../../utils/formatCop';
import {
  buildMembersById,
  inflowContributorLabel,
  initiativeBalance,
  sumInitiativeInflows,
  sumInitiativeOutflows,
} from '../../utils/financeInitiativeTotals';

export function FinanceInitiativesTransparencySection({
  showAdminLink = false,
}: Readonly<{ showAdminLink?: boolean }>) {
  const initiativesQ = useFinanceInitiativeDetails();
  const membersQ = useFinanceInitiativeMemberOptions(initiativesQ.isSuccess);

  const membersById = useMemo(
    () => buildMembersById(membersQ.data ?? []),
    [membersQ.data]
  );

  const initiatives = initiativesQ.data ?? [];
  const loading = initiativesQ.isLoading;

  return (
    <section className="rounded-2xl border border-dark-200 bg-white overflow-hidden">
      <header className="px-6 py-4 border-b border-dark-100 bg-dark-900/5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-dark-900">Iniciativas (recibimientos, banderas…)</h2>
          <p className="text-sm text-dark-500 mt-1">
            Recaudación por integrante, inversiones y facturas documentadas por coordinación.
          </p>
        </div>
        {showAdminLink && (
          <Link
            to="/admin/iniciativas"
            className="text-sm font-medium text-primary-500 hover:text-primary-600 shrink-0"
          >
            Gestionar iniciativas →
          </Link>
        )}
      </header>

      {loading && (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      )}

      {!loading && initiatives.length === 0 && (
        <p className="p-6 text-dark-500 text-sm">Aún no hay iniciativas registradas.</p>
      )}

      {!loading && initiatives.length > 0 && (
        <div className="divide-y divide-dark-100">
          {initiatives.map((initiative) => {
            const received = sumInitiativeInflows(initiative.inflows);
            const spent = sumInitiativeOutflows(initiative.outflows);
            const balance = initiativeBalance(initiative);

            return (
              <article key={initiative.id} className="p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-semibold text-dark-900">{initiative.title}</h3>
                    <p className="text-sm text-dark-500">
                      {FINANCE_INITIATIVE_KIND_LABELS[initiative.kind]}
                      {initiative.status === 'closed' ? ' · Cerrada' : ' · En curso'}
                    </p>
                    {initiative.description?.trim() && (
                      <p className="text-sm text-dark-600 mt-2">{initiative.description}</p>
                    )}
                  </div>
                  <div className="text-right text-sm">
                    <p>
                      <span className="text-dark-500">Recibido: </span>
                      <span className="font-semibold text-dark-900">{formatCop(received)}</span>
                    </p>
                    <p>
                      <span className="text-dark-500">Invertido: </span>
                      <span className="font-semibold text-dark-900">{formatCop(spent)}</span>
                    </p>
                    <p>
                      <span className="text-dark-500">Saldo: </span>
                      <span className="font-semibold text-primary-600">{formatCop(balance)}</span>
                    </p>
                  </div>
                </div>

                {initiative.inflows.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-dark-100">
                    <table className="w-full text-sm">
                      <thead className="bg-dark-50 text-left text-dark-600">
                        <tr>
                          <th className="px-3 py-2 font-medium">Fecha</th>
                          <th className="px-3 py-2 font-medium">Integrante / aportante</th>
                          <th className="px-3 py-2 font-medium">Monto</th>
                          <th className="px-3 py-2 font-medium">Notas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-dark-100">
                        {initiative.inflows.map((row) => (
                          <tr key={row.id}>
                            <td className="px-3 py-2 text-dark-700">
                              {new Date(row.received_at).toLocaleDateString('es-CO')}
                            </td>
                            <td className="px-3 py-2 text-dark-800">
                              {inflowContributorLabel(row, membersById)}
                            </td>
                            <td className="px-3 py-2 font-medium">{formatCop(row.amount_cents)}</td>
                            <td className="px-3 py-2 text-dark-500">{row.notes?.trim() || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {initiative.outflows.length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-dark-100">
                    <table className="w-full text-sm">
                      <thead className="bg-dark-50 text-left text-dark-600">
                        <tr>
                          <th className="px-3 py-2 font-medium">Fecha</th>
                          <th className="px-3 py-2 font-medium">Concepto</th>
                          <th className="px-3 py-2 font-medium">Monto</th>
                          <th className="px-3 py-2 font-medium">Factura</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-dark-100">
                        {initiative.outflows.map((row) => (
                          <tr key={row.id}>
                            <td className="px-3 py-2 text-dark-700">
                              {new Date(row.spent_at).toLocaleDateString('es-CO')}
                            </td>
                            <td className="px-3 py-2 text-dark-800">{row.title}</td>
                            <td className="px-3 py-2 font-medium">{formatCop(row.amount_cents)}</td>
                            <td className="px-3 py-2">
                              {row.receipt_storage_path ? (
                                <FinanceInitiativeReceiptButton storagePath={row.receipt_storage_path} />
                              ) : (
                                <span className="text-dark-400">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
