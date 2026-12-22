const COLOMBIA_TIME_ZONE = 'America/Bogota';

/** Formatea instantes en hora de Colombia; el runtime de Vercel corre en UTC. */
export function formatColombiaDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString('es-CO', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: COLOMBIA_TIME_ZONE,
  });
}
