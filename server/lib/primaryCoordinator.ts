import { getSupabaseAdmin } from './supabaseAdmin.js';

/** Coordinador principal: único autorizado a gestionar/eliminar integrantes y editar iniciativas financieras. */
export const PRIMARY_COORDINATOR_EMAIL = 'legionbacainterbogota@gmail.com';

export function normalizePrimaryCoordinatorEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isPrimaryCoordinatorEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return normalizePrimaryCoordinatorEmail(email) === PRIMARY_COORDINATOR_EMAIL;
}

export async function isPrimaryCoordinator(userId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('email, role, status')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return false;
  if (data.role !== 'coordinator_admin' || data.status !== 'active') return false;
  return isPrimaryCoordinatorEmail(String(data.email));
}
