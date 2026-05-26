import { supabase } from './supabaseClient';
import { FINANCE_RECEIPTS_BUCKET } from './financeService';
import type {
  FinanceInitiative,
  FinanceInitiativeDetail,
  FinanceInitiativeInflow,
  FinanceInitiativeKind,
  FinanceInitiativeMemberOption,
  FinanceInitiativeOutflow,
  FinanceInitiativeStatus,
} from '../types';

const INITIATIVE_COLUMNS = 'id, title, kind, description, status, created_by, created_at, updated_at';
const INFLOW_COLUMNS =
  'id, initiative_id, member_user_id, contributor_name, amount_cents, received_at, notes, created_by, created_at';
const OUTFLOW_COLUMNS =
  'id, initiative_id, title, description, amount_cents, spent_at, receipt_storage_path, created_by, created_at, updated_at';

function mapDetail(
  initiative: FinanceInitiative,
  inflows: FinanceInitiativeInflow[],
  outflows: FinanceInitiativeOutflow[]
): FinanceInitiativeDetail {
  return {
    ...initiative,
    inflows: inflows.filter((row) => row.initiative_id === initiative.id),
    outflows: outflows.filter((row) => row.initiative_id === initiative.id),
  };
}

export const financeInitiativeService = {
  async listActiveMembersForPicker(): Promise<FinanceInitiativeMemberOption[]> {
    const { data, error } = await supabase
      .from('users')
      .select('id, full_name, member_id')
      .eq('status', 'active')
      .order('full_name', { ascending: true })
      .limit(500);

    if (error) throw error;
    return (data ?? []) as FinanceInitiativeMemberOption[];
  },

  async listInitiativeDetails(): Promise<FinanceInitiativeDetail[]> {
    const [initiativesRes, inflowsRes, outflowsRes] = await Promise.all([
      supabase.from('finance_initiatives').select(INITIATIVE_COLUMNS).order('created_at', { ascending: false }),
      supabase.from('finance_initiative_inflows').select(INFLOW_COLUMNS).order('received_at', { ascending: false }),
      supabase
        .from('finance_initiative_outflows')
        .select(OUTFLOW_COLUMNS)
        .order('spent_at', { ascending: false }),
    ]);

    if (initiativesRes.error) throw initiativesRes.error;
    if (inflowsRes.error) throw inflowsRes.error;
    if (outflowsRes.error) throw outflowsRes.error;

    const initiatives = (initiativesRes.data ?? []) as FinanceInitiative[];
    const inflows = (inflowsRes.data ?? []) as FinanceInitiativeInflow[];
    const outflows = (outflowsRes.data ?? []) as FinanceInitiativeOutflow[];

    return initiatives.map((initiative) => mapDetail(initiative, inflows, outflows));
  },

  async createInitiative(input: Readonly<{
    title: string;
    kind: FinanceInitiativeKind;
    description: string | null;
    createdBy: string;
  }>): Promise<FinanceInitiative> {
    const { data, error } = await supabase
      .from('finance_initiatives')
      .insert({
        title: input.title.trim(),
        kind: input.kind,
        description: input.description?.trim() || null,
        created_by: input.createdBy,
      })
      .select(INITIATIVE_COLUMNS)
      .single();

    if (error) throw error;
    return data as FinanceInitiative;
  },

  async updateInitiative(
    initiativeId: string,
    patch: Readonly<{
      title: string;
      kind: FinanceInitiativeKind;
      description: string | null;
      status: FinanceInitiativeStatus;
    }>
  ): Promise<void> {
    const { error } = await supabase
      .from('finance_initiatives')
      .update({
        title: patch.title.trim(),
        kind: patch.kind,
        description: patch.description?.trim() || null,
        status: patch.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', initiativeId);

    if (error) throw error;
  },

  async updateInitiativeStatus(initiativeId: string, status: FinanceInitiativeStatus): Promise<void> {
    const { error } = await supabase
      .from('finance_initiatives')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', initiativeId);

    if (error) throw error;
  },

  async deleteInitiative(initiativeId: string): Promise<void> {
    const { error } = await supabase.from('finance_initiatives').delete().eq('id', initiativeId);
    if (error) throw error;
  },

  async deleteInflow(inflowId: string): Promise<void> {
    const { error } = await supabase.from('finance_initiative_inflows').delete().eq('id', inflowId);
    if (error) throw error;
  },

  async deleteOutflow(outflowId: string): Promise<void> {
    const { error } = await supabase.from('finance_initiative_outflows').delete().eq('id', outflowId);
    if (error) throw error;
  },

  async createInflow(input: Readonly<{
    initiativeId: string;
    memberUserId: string | null;
    contributorName: string | null;
    amountCents: number;
    receivedAt: string;
    notes: string | null;
    createdBy: string;
  }>): Promise<FinanceInitiativeInflow> {
    const { data, error } = await supabase
      .from('finance_initiative_inflows')
      .insert({
        initiative_id: input.initiativeId,
        member_user_id: input.memberUserId,
        contributor_name: input.contributorName?.trim() || null,
        amount_cents: input.amountCents,
        received_at: input.receivedAt,
        notes: input.notes?.trim() || null,
        created_by: input.createdBy,
      })
      .select(INFLOW_COLUMNS)
      .single();

    if (error) throw error;
    return data as FinanceInitiativeInflow;
  },

  async createOutflow(input: Readonly<{
    initiativeId: string;
    title: string;
    description: string | null;
    amountCents: number;
    spentAt: string;
    createdBy: string;
  }>): Promise<FinanceInitiativeOutflow> {
    const { data, error } = await supabase
      .from('finance_initiative_outflows')
      .insert({
        initiative_id: input.initiativeId,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        amount_cents: input.amountCents,
        spent_at: input.spentAt,
        created_by: input.createdBy,
      })
      .select(OUTFLOW_COLUMNS)
      .single();

    if (error) throw error;
    return data as FinanceInitiativeOutflow;
  },

  async updateOutflowReceiptPath(outflowId: string, receiptStoragePath: string): Promise<void> {
    const { error } = await supabase
      .from('finance_initiative_outflows')
      .update({ receipt_storage_path: receiptStoragePath, updated_at: new Date().toISOString() })
      .eq('id', outflowId);

    if (error) throw error;
  },

  async uploadOutflowReceipt(
    initiativeId: string,
    outflowId: string,
    file: File,
    safeFileName: string
  ): Promise<string> {
    const storagePath = `initiatives/${initiativeId}/${outflowId}/${safeFileName}`;
    const { error } = await supabase.storage.from(FINANCE_RECEIPTS_BUCKET).upload(storagePath, file, {
      upsert: true,
      contentType: file.type || undefined,
    });
    if (error) throw error;
    return storagePath;
  },

  async getReceiptSignedUrl(storagePath: string, expiresInSeconds = 600): Promise<string | null> {
    const { data, error } = await supabase.storage
      .from(FINANCE_RECEIPTS_BUCKET)
      .createSignedUrl(storagePath, expiresInSeconds);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  },
};
