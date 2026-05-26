import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { financeInitiativeService } from '../services/financeInitiativeService';
import type { FinanceInitiativeDetail, FinanceInitiativeMemberOption } from '../types';

export const FINANCE_INITIATIVES_QUERY_KEY = ['finance-initiatives'] as const;
export const FINANCE_INITIATIVE_MEMBERS_QUERY_KEY = ['finance-initiative-members'] as const;

export const useFinanceInitiativeDetails = () => {
  return useQuery<FinanceInitiativeDetail[]>({
    queryKey: [...FINANCE_INITIATIVES_QUERY_KEY],
    queryFn: () => financeInitiativeService.listInitiativeDetails(),
  });
};

export const useFinanceInitiativeMemberOptions = (enabled = true) => {
  return useQuery<FinanceInitiativeMemberOption[]>({
    queryKey: [...FINANCE_INITIATIVE_MEMBERS_QUERY_KEY],
    queryFn: () => financeInitiativeService.listActiveMembersForPicker(),
    enabled,
  });
};

function invalidateInitiatives(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: [...FINANCE_INITIATIVES_QUERY_KEY] });
}

export const useCreateFinanceInitiative = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: financeInitiativeService.createInitiative,
    onSuccess: () => invalidateInitiatives(queryClient),
  });
};

export const useUpdateFinanceInitiativeStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ initiativeId, status }: { initiativeId: string; status: 'active' | 'closed' }) =>
      financeInitiativeService.updateInitiativeStatus(initiativeId, status),
    onSuccess: () => invalidateInitiatives(queryClient),
  });
};

export const useUpdateFinanceInitiative = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      initiativeId,
      patch,
    }: {
      initiativeId: string;
      patch: Parameters<typeof financeInitiativeService.updateInitiative>[1];
    }) => financeInitiativeService.updateInitiative(initiativeId, patch),
    onSuccess: () => invalidateInitiatives(queryClient),
  });
};

export const useDeleteFinanceInitiative = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (initiativeId: string) => financeInitiativeService.deleteInitiative(initiativeId),
    onSuccess: () => invalidateInitiatives(queryClient),
  });
};

export const useDeleteFinanceInitiativeInflow = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inflowId: string) => financeInitiativeService.deleteInflow(inflowId),
    onSuccess: () => invalidateInitiatives(queryClient),
  });
};

export const useDeleteFinanceInitiativeOutflow = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (outflowId: string) => financeInitiativeService.deleteOutflow(outflowId),
    onSuccess: () => invalidateInitiatives(queryClient),
  });
};

export const useCreateFinanceInitiativeInflow = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: financeInitiativeService.createInflow,
    onSuccess: () => invalidateInitiatives(queryClient),
  });
};

export const useCreateFinanceInitiativeOutflow = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: financeInitiativeService.createOutflow,
    onSuccess: () => invalidateInitiatives(queryClient),
  });
};
