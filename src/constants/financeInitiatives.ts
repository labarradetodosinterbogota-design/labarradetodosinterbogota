import type { FinanceInitiativeKind } from '../types';

export const FINANCE_INITIATIVE_KIND_LABELS: Record<FinanceInitiativeKind, string> = {
  recibimiento: 'Recibimiento',
  bandera: 'Bandera',
  otro: 'Otra iniciativa',
};

export const FINANCE_INITIATIVE_KIND_OPTIONS = (
  Object.entries(FINANCE_INITIATIVE_KIND_LABELS) as [FinanceInitiativeKind, string][]
).map(([value, label]) => ({ value, label }));
