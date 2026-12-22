const COLOMBIA_TIME_ZONE = 'America/Bogota';

/** Formatea instantes en hora de Colombia, independiente de la zona del dispositivo. */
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
