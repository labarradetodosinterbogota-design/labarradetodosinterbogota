import { supabase } from './supabaseClient';
import { sanitizeGalleryFileName } from '../utils/sanitizeGalleryFileName';
import type {
  Raffle,
  RaffleNumber,
  RaffleOrderStatus,
  RaffleOrderWithNumbers,
  RaffleReservationReceipt,
  RaffleSellerAssignment,
  RaffleSellerCandidate,
  RaffleStatus,
} from '../types';

export const RAFFLE_PAYMENTS_BUCKET = 'raffle-payments';

const RAFFLE_COLUMNS =
  'id, title, description, total_numbers, price_cents, lottery_name, winning_digits, draw_at, status, created_by, created_at, updated_at';

export const raffleService = {
  async listPublicRaffles(): Promise<Raffle[]> {
    const { data, error } = await supabase
      .from('raffles')
      .select(RAFFLE_COLUMNS)
      .in('status', ['open', 'closed', 'drawn'])
      .order('draw_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as Raffle[];
  },

  async getRaffle(id: string): Promise<Raffle> {
    const { data, error } = await supabase.from('raffles').select(RAFFLE_COLUMNS).eq('id', id).single();
    if (error) throw error;
    return data as Raffle;
  },

  async listNumbers(raffleId: string): Promise<RaffleNumber[]> {
    const { data, error } = await supabase
      .from('raffle_numbers')
      .select('id, raffle_id, number_value, status, pre_reserved')
      .eq('raffle_id', raffleId)
      .order('number_value', { ascending: true });
    if (error) throw error;
    return (data ?? []) as RaffleNumber[];
  },

  async createRaffle(input: Readonly<{
    title: string;
    description: string | null;
    totalNumbers: number;
    priceCents: number;
    lotteryName: string;
    winningDigits: number;
    drawAt: string;
  }>): Promise<string> {
    const { data, error } = await supabase.rpc('create_raffle_with_numbers', {
      p_title: input.title,
      p_description: input.description,
      p_total_numbers: input.totalNumbers,
      p_price_cents: input.priceCents,
      p_lottery_name: input.lotteryName,
      p_winning_digits: input.winningDigits,
      p_draw_at: input.drawAt,
    });
    if (error) throw error;
    return data as string;
  },

  async setRaffleStatus(raffleId: string, status: RaffleStatus): Promise<void> {
    const { error } = await supabase.rpc('set_raffle_status', {
      p_raffle_id: raffleId,
      p_status: status,
    });
    if (error) throw error;
  },

  async updateRaffleDetails(input: Readonly<{
    raffleId: string;
    title: string;
    description: string | null;
    priceCents: number;
    lotteryName: string;
    winningDigits: number;
    drawAt: string;
  }>): Promise<void> {
    const { error } = await supabase.rpc('update_raffle_details', {
      p_raffle_id: input.raffleId,
      p_title: input.title,
      p_description: input.description,
      p_price_cents: input.priceCents,
      p_lottery_name: input.lotteryName,
      p_winning_digits: input.winningDigits,
      p_draw_at: input.drawAt,
    });
    if (error) throw error;
  },

  async deleteRaffle(raffleId: string): Promise<void> {
    const { error } = await supabase.rpc('delete_raffle', {
      p_raffle_id: raffleId,
    });
    if (error) throw error;
  },

  async uploadPaymentProof(raffleId: string, file: File): Promise<string> {
    const safeName = sanitizeGalleryFileName(file.name);
    const stamp = Date.now();
    const path = `${raffleId}/${stamp}-${safeName}`;
    const { error } = await supabase.storage.from(RAFFLE_PAYMENTS_BUCKET).upload(path, file, {
      upsert: false,
      contentType: file.type || undefined,
    });
    if (error) throw error;
    return path;
  },

  async submitOrder(input: Readonly<{
    raffleId: string;
    buyerName: string;
    buyerEmail: string;
    buyerPhone: string | null;
    numberValues: number[];
    paymentStoragePath: string;
  }>): Promise<string> {
    const { data, error } = await supabase.rpc('submit_raffle_order', {
      p_raffle_id: input.raffleId,
      p_buyer_name: input.buyerName,
      p_buyer_email: input.buyerEmail,
      p_buyer_phone: input.buyerPhone,
      p_number_values: input.numberValues,
      p_payment_storage_path: input.paymentStoragePath,
    });
    if (error) throw error;
    return data as string;
  },

  async listOrdersForRaffle(raffleId: string): Promise<RaffleOrderWithNumbers[]> {
    const { data: orders, error } = await supabase
      .from('raffle_orders')
      .select('*')
      .eq('raffle_id', raffleId)
      .order('created_at', { ascending: false });
    if (error) throw error;

    const orderRows = orders ?? [];
    if (orderRows.length === 0) return [];

    const orderIds = orderRows.map((o) => o.id as string);
    const { data: links, error: linkErr } = await supabase
      .from('raffle_order_numbers')
      .select('order_id, raffle_number_id')
      .in('order_id', orderIds);
    if (linkErr) throw linkErr;

    const numberIds = [...new Set((links ?? []).map((l) => l.raffle_number_id as string))];
    let numbers: Array<{ id: string; number_value: number }> = [];
    if (numberIds.length > 0) {
      const { data, error: numErr } = await supabase
        .from('raffle_numbers')
        .select('id, number_value')
        .in('id', numberIds);
      if (numErr) throw numErr;
      numbers = (data ?? []) as Array<{ id: string; number_value: number }>;
    }

    const valueById = new Map(numbers.map((n) => [n.id, n.number_value]));
    const valuesByOrder = new Map<string, number[]>();
    for (const link of links ?? []) {
      const oid = link.order_id as string;
      const val = valueById.get(link.raffle_number_id as string);
      if (val === undefined) continue;
      const arr = valuesByOrder.get(oid) ?? [];
      arr.push(val);
      valuesByOrder.set(oid, arr);
    }

    return orderRows.map((o) => ({
      ...(o as Omit<RaffleOrderWithNumbers, 'number_values'>),
      number_values: (valuesByOrder.get(o.id as string) ?? []).sort((a, b) => a - b),
    }));
  },

  async reviewOrder(orderId: string, approve: boolean, note: string | null): Promise<void> {
    const { error } = await supabase.rpc('review_raffle_order', {
      p_order_id: orderId,
      p_approve: approve,
      p_note: note,
    });
    if (error) throw error;
  },

  async getPaymentSignedUrl(storagePath: string, expiresInSeconds = 600): Promise<string | null> {
    const { data, error } = await supabase.storage
      .from(RAFFLE_PAYMENTS_BUCKET)
      .createSignedUrl(storagePath, expiresInSeconds);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  },

  async getReservationReceipt(input: Readonly<{
    raffleId: string;
    buyerEmail: string;
    numberValue: number;
  }>): Promise<RaffleReservationReceipt> {
    const { data, error } = await supabase.rpc('get_raffle_reservation_receipt', {
      p_raffle_id: input.raffleId,
      p_buyer_email: input.buyerEmail,
      p_number_value: input.numberValue,
    });
    if (error) throw error;
    return data as RaffleReservationReceipt;
  },

  async sendReservationEmail(input: Readonly<{ raffleId: string; numberValue: number }>): Promise<{
    to: string;
    numberValues: number[];
  }> {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Sesión no válida.');
    }
    const res = await fetch('/api/email/send-raffle-reservation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        raffleId: input.raffleId,
        numberValue: input.numberValue,
      }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
      to?: string;
      numberValues?: number[];
    };
    if (!res.ok) {
      throw new Error(payload.message || payload.error || 'No se pudo enviar el correo.');
    }
    return {
      to: payload.to ?? '',
      numberValues: payload.numberValues ?? [input.numberValue],
    };
  },

  async listSellerCandidates(): Promise<RaffleSellerCandidate[]> {
    const { data, error } = await supabase
      .from('users')
      .select('id, full_name, email, member_id')
      .eq('status', 'active')
      .order('full_name', { ascending: true });
    if (error) throw error;
    return (data ?? []) as RaffleSellerCandidate[];
  },

  async listSellerAssignments(raffleId: string): Promise<RaffleSellerAssignment[]> {
    const { data: assignments, error } = await supabase
      .from('raffle_seller_assignments')
      .select('id, raffle_id, seller_user_id, seller_name, seller_email, seller_phone, note, created_at')
      .eq('raffle_id', raffleId)
      .order('created_at', { ascending: false });
    if (error) throw error;

    const rows = assignments ?? [];
    if (rows.length === 0) return [];

    const assignmentIds = rows.map((row) => row.id as string);
    const sellerIds = [
      ...new Set(
        rows
          .map((row) => row.seller_user_id as string | null)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    const { data: links, error: linkErr } = await supabase
      .from('raffle_seller_assignment_numbers')
      .select('assignment_id, raffle_number_id')
      .in('assignment_id', assignmentIds);
    if (linkErr) throw linkErr;

    const numberIds = [...new Set((links ?? []).map((link) => link.raffle_number_id as string))];
    let numbers: Array<{ id: string; number_value: number }> = [];
    if (numberIds.length > 0) {
      const { data, error: numErr } = await supabase
        .from('raffle_numbers')
        .select('id, number_value')
        .in('id', numberIds);
      if (numErr) throw numErr;
      numbers = (data ?? []) as Array<{ id: string; number_value: number }>;
    }

    let sellers: Array<{ id: string; full_name: string; email: string }> = [];
    if (sellerIds.length > 0) {
      const { data, error: sellerErr } = await supabase
        .from('users')
        .select('id, full_name, email')
        .in('id', sellerIds);
      if (sellerErr) throw sellerErr;
      sellers = (data ?? []) as Array<{ id: string; full_name: string; email: string }>;
    }

    const valueById = new Map(numbers.map((n) => [n.id, n.number_value]));
    const valuesByAssignment = new Map<string, number[]>();
    for (const link of links ?? []) {
      const assignmentId = link.assignment_id as string;
      const value = valueById.get(link.raffle_number_id as string);
      if (value === undefined) continue;
      const current = valuesByAssignment.get(assignmentId) ?? [];
      current.push(value);
      valuesByAssignment.set(assignmentId, current);
    }

    const sellerById = new Map(
      sellers.map((seller) => [
        seller.id,
        { full_name: seller.full_name, email: seller.email },
      ])
    );

    return rows.map((row) => {
      const sellerId = (row.seller_user_id as string | null) ?? null;
      const seller = sellerId ? sellerById.get(sellerId) : undefined;
      const storedName = String(row.seller_name ?? '').trim();
      const storedEmail = String(row.seller_email ?? '').trim();
      return {
        id: row.id as string,
        raffle_id: row.raffle_id as string,
        seller_user_id: sellerId,
        seller_name: storedName || seller?.full_name || 'Vendedor',
        seller_email: storedEmail || seller?.email || '',
        seller_phone: (row.seller_phone as string | null) ?? null,
        note: (row.note as string | null) ?? null,
        created_at: row.created_at as string,
        number_values: (valuesByAssignment.get(row.id as string) ?? []).sort((a, b) => a - b),
      };
    });
  },

  async assignNumbersToSeller(input: Readonly<{
    raffleId: string;
    sellerUserId: string | null;
    sellerName: string;
    sellerEmail: string;
    sellerPhone: string | null;
    numberValues: number[];
    note: string | null;
  }>): Promise<string> {
    const { data, error } = await supabase.rpc('assign_raffle_numbers_to_seller', {
      p_raffle_id: input.raffleId,
      p_seller_user_id: input.sellerUserId,
      p_seller_name: input.sellerName,
      p_seller_email: input.sellerEmail,
      p_seller_phone: input.sellerPhone,
      p_number_values: input.numberValues,
      p_note: input.note,
    });
    if (error) throw error;
    return data as string;
  },

  async releaseSellerAssignment(assignmentId: string): Promise<void> {
    const { error } = await supabase.rpc('release_raffle_seller_assignment', {
      p_assignment_id: assignmentId,
    });
    if (error) throw error;
  },

  orderStatusLabel(status: RaffleOrderStatus): string {
    switch (status) {
      case 'pending_verification':
        return 'Pendiente de verificación';
      case 'reserved':
        return 'Reservado';
      case 'rejected':
        return 'Rechazado';
      default:
        return status;
    }
  },
};
