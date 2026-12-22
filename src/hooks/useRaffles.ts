import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { raffleService } from '../services/raffleService';
import type {
  Raffle,
  RaffleNumber,
  RaffleOrderWithNumbers,
  RaffleSellerAssignment,
  RaffleSellerCandidate,
  RaffleStatus,
} from '../types';

export const RAFFLES_QUERY_KEY = ['raffles'] as const;

export function usePublicRaffles() {
  return useQuery<Raffle[]>({
    queryKey: [...RAFFLES_QUERY_KEY, 'public'],
    queryFn: () => raffleService.listPublicRaffles(),
  });
}

export function useRaffle(raffleId: string | undefined) {
  return useQuery<Raffle>({
    queryKey: [...RAFFLES_QUERY_KEY, 'detail', raffleId],
    queryFn: () => raffleService.getRaffle(raffleId as string),
    enabled: Boolean(raffleId),
  });
}

export function useRaffleNumbers(raffleId: string | undefined) {
  return useQuery<RaffleNumber[]>({
    queryKey: [...RAFFLES_QUERY_KEY, 'numbers', raffleId],
    queryFn: () => raffleService.listNumbers(raffleId as string),
    enabled: Boolean(raffleId),
  });
}

export function useRaffleOrders(raffleId: string | undefined, enabled = true) {
  return useQuery<RaffleOrderWithNumbers[]>({
    queryKey: [...RAFFLES_QUERY_KEY, 'orders', raffleId],
    queryFn: () => raffleService.listOrdersForRaffle(raffleId as string),
    enabled: Boolean(raffleId) && enabled,
  });
}

export function useRaffleSellerCandidates(enabled = true) {
  return useQuery<RaffleSellerCandidate[]>({
    queryKey: [...RAFFLES_QUERY_KEY, 'seller-candidates'],
    queryFn: () => raffleService.listSellerCandidates(),
    enabled,
  });
}

export function useRaffleSellerAssignments(raffleId: string | undefined, enabled = true) {
  return useQuery<RaffleSellerAssignment[]>({
    queryKey: [...RAFFLES_QUERY_KEY, 'seller-assignments', raffleId],
    queryFn: () => raffleService.listSellerAssignments(raffleId as string),
    enabled: Boolean(raffleId) && enabled,
  });
}

function invalidateRaffle(queryClient: ReturnType<typeof useQueryClient>, raffleId?: string) {
  void queryClient.invalidateQueries({ queryKey: [...RAFFLES_QUERY_KEY] });
  if (raffleId) {
    void queryClient.invalidateQueries({ queryKey: [...RAFFLES_QUERY_KEY, 'numbers', raffleId] });
    void queryClient.invalidateQueries({ queryKey: [...RAFFLES_QUERY_KEY, 'orders', raffleId] });
    void queryClient.invalidateQueries({
      queryKey: [...RAFFLES_QUERY_KEY, 'seller-assignments', raffleId],
    });
  }
}

export function useCreateRaffle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: raffleService.createRaffle,
    onSuccess: () => invalidateRaffle(queryClient),
  });
}

export function useSetRaffleStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ raffleId, status }: { raffleId: string; status: RaffleStatus }) =>
      raffleService.setRaffleStatus(raffleId, status),
    onSuccess: (_data, vars) => invalidateRaffle(queryClient, vars.raffleId),
  });
}

export function useUpdateRaffleDetails() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: raffleService.updateRaffleDetails,
    onSuccess: (_data, vars) => invalidateRaffle(queryClient, vars.raffleId),
  });
}

export function useDeleteRaffle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (raffleId: string) => raffleService.deleteRaffle(raffleId),
    onSuccess: () => invalidateRaffle(queryClient),
  });
}

export function useSubmitRaffleOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: raffleService.submitOrder,
    onSuccess: (_data, vars) => invalidateRaffle(queryClient, vars.raffleId),
  });
}

export function useReviewRaffleOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      orderId: string;
      approve: boolean;
      note: string | null;
      raffleId: string;
    }) => raffleService.reviewOrder(input.orderId, input.approve, input.note),
    onSuccess: (_data, vars) => invalidateRaffle(queryClient, vars.raffleId),
  });
}

export function useAssignRaffleNumbersToSeller() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: raffleService.assignNumbersToSeller,
    onSuccess: (_data, vars) => invalidateRaffle(queryClient, vars.raffleId),
  });
}

export function useReleaseRaffleSellerAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { assignmentId: string; raffleId: string }) =>
      raffleService.releaseSellerAssignment(input.assignmentId),
    onSuccess: (_data, vars) => invalidateRaffle(queryClient, vars.raffleId),
  });
}
