/** Coordinador principal: único autorizado a gestionar/eliminar integrantes y editar iniciativas financieras. */
export const PRIMARY_COORDINATOR_EMAIL = 'legionbacainterbogota@gmail.com';

export function normalizePrimaryCoordinatorEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isPrimaryCoordinatorEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return normalizePrimaryCoordinatorEmail(email) === PRIMARY_COORDINATOR_EMAIL;
}

export function isPrimaryCoordinatorUser(
  user: Readonly<{ email: string; role: string; status?: string }> | null | undefined
): boolean {
  if (!user) return false;
  if (user.role !== 'coordinator_admin') return false;
  if (user.status !== undefined && user.status !== 'active') return false;
  return isPrimaryCoordinatorEmail(user.email);
}
