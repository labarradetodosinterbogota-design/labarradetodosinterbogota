/** Loterías locales de Colombia usadas para definir el resultado del sorteo. */
export const COLOMBIAN_LOTTERY_OPTIONS = [
  { value: 'Lotería de Bogotá', label: 'Lotería de Bogotá' },
  { value: 'Lotería de Medellín', label: 'Lotería de Medellín' },
  { value: 'Lotería del Valle', label: 'Lotería del Valle' },
  { value: 'Lotería de Cundinamarca', label: 'Lotería de Cundinamarca' },
  { value: 'Lotería de Manizales', label: 'Lotería de Manizales' },
  { value: 'Lotería del Quindío', label: 'Lotería del Quindío' },
  { value: 'Lotería de Santander', label: 'Lotería de Santander' },
  { value: 'Lotería de Boyacá', label: 'Lotería de Boyacá' },
  { value: 'Lotería de Risaralda', label: 'Lotería de Risaralda' },
  { value: 'Lotería Cruz Roja', label: 'Lotería Cruz Roja' },
  { value: 'Lotería de Cauca', label: 'Lotería de Cauca' },
  { value: 'Lotería del Meta', label: 'Lotería del Meta' },
] as const;

export const RAFFLE_TOTAL_NUMBER_OPTIONS = [
  { value: '100', label: '100 números (00–99)' },
  { value: '200', label: '200 números (000–199)' },
  { value: '300', label: '300 números (000–299)' },
  { value: '400', label: '400 números (000–399)' },
  { value: '500', label: '500 números (000–499)' },
] as const;

export const RAFFLE_WINNING_DIGITS_OPTIONS = [
  { value: '2', label: 'Últimos 2 dígitos' },
  { value: '3', label: 'Últimos 3 dígitos' },
  { value: '4', label: 'Últimos 4 dígitos' },
] as const;

export function formatRaffleNumber(value: number, totalNumbers: number): string {
  const width = totalNumbers <= 100 ? 2 : 3;
  return String(value).padStart(width, '0');
}
