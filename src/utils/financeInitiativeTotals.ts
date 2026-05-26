import type { FinanceInitiativeDetail, FinanceInitiativeInflow, FinanceInitiativeMemberOption } from '../types';

export function sumInitiativeInflows(inflows: readonly FinanceInitiativeInflow[]): number {
  return inflows.reduce((acc, row) => acc + row.amount_cents, 0);
}

export function sumInitiativeOutflows(outflows: readonly { amount_cents: number }[]): number {
  return outflows.reduce((acc, row) => acc + row.amount_cents, 0);
}

export function inflowContributorLabel(
  inflow: Readonly<FinanceInitiativeInflow>,
  membersById: ReadonlyMap<string, FinanceInitiativeMemberOption>
): string {
  if (inflow.member_user_id) {
    const member = membersById.get(inflow.member_user_id);
    if (member) {
      return member.member_id ? `${member.full_name} (${member.member_id})` : member.full_name;
    }
    return 'Integrante';
  }
  return inflow.contributor_name?.trim() || 'Sin nombre';
}

export function buildMembersById(
  members: readonly FinanceInitiativeMemberOption[]
): Map<string, FinanceInitiativeMemberOption> {
  return new Map(members.map((m) => [m.id, m]));
}

export function initiativeBalance(detail: Readonly<FinanceInitiativeDetail>): number {
  return sumInitiativeInflows(detail.inflows) - sumInitiativeOutflows(detail.outflows);
}
