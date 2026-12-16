import React from 'react';
import { Link } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import { Alert, Badge, Button, Spinner } from '../../components/atoms';
import { usePublicRaffles } from '../../hooks/useRaffles';
import { formatCop } from '../../utils/formatCop';
import type { Raffle } from '../../types';

function statusBadge(status: Raffle['status']): { label: string; variant: 'success' | 'secondary' | 'info' } {
  if (status === 'open') return { label: 'Abierto', variant: 'success' };
  if (status === 'closed') return { label: 'Cerrado', variant: 'secondary' };
  return { label: 'Jugado', variant: 'info' };
}

export const Raffles: React.FC = () => {
  const rafflesQ = usePublicRaffles();
  const raffles = rafflesQ.data ?? [];

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-lg border border-dark-200 p-6">
        <div className="flex items-center gap-3 mb-2">
          <Ticket className="w-8 h-8 text-primary-400" aria-hidden />
          <h1 className="text-4xl font-bold text-dark-900">Sorteos</h1>
        </div>
        <p className="text-dark-600 max-w-3xl">
          Elige tus números, sube el comprobante de pago y, tras la verificación de coordinación, tu número
          queda reservado. El ganador se define con los últimos dígitos de la lotería local indicada en cada
          sorteo.
        </p>
      </div>

      {rafflesQ.isLoading && (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      )}

      {rafflesQ.isError && (
        <Alert type="error" message="No se pudieron cargar los sorteos. Intenta de nuevo más tarde." />
      )}

      {!rafflesQ.isLoading && raffles.length === 0 && (
        <div className="bg-white rounded-lg border border-dark-200 p-10 text-center text-dark-600">
          Aún no hay sorteos publicados.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {raffles.map((raffle) => {
          const badge = statusBadge(raffle.status);
          const drawLabel = new Date(raffle.draw_at).toLocaleString('es-CO', {
            dateStyle: 'long',
            timeStyle: 'short',
          });
          return (
            <article
              key={raffle.id}
              className="bg-white rounded-lg border border-dark-200 p-6 flex flex-col gap-4 hover:shadow-lg transition-shadow"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-xl font-semibold text-dark-900">{raffle.title}</h2>
                <Badge variant={badge.variant}>{badge.label}</Badge>
              </div>
              {raffle.description?.trim() && (
                <p className="text-sm text-dark-600 line-clamp-3">{raffle.description}</p>
              )}
              <ul className="text-sm text-dark-700 space-y-1">
                <li>
                  <span className="text-dark-500">Números: </span>
                  {raffle.total_numbers}
                </li>
                <li>
                  <span className="text-dark-500">Valor por número: </span>
                  {formatCop(raffle.price_cents)}
                </li>
                <li>
                  <span className="text-dark-500">Lotería: </span>
                  {raffle.lottery_name} (últimos {raffle.winning_digits} dígitos)
                </li>
                <li>
                  <span className="text-dark-500">Juega: </span>
                  {drawLabel}
                </li>
              </ul>
              <div className="mt-auto pt-2">
                <Link to={`/sorteos/${raffle.id}`}>
                  <Button variant="primary" size="sm" disabled={raffle.status !== 'open'}>
                    {raffle.status === 'open' ? 'Elegir números' : 'Ver detalle'}
                  </Button>
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
