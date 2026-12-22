export enum UserRole {
  BASIC_USER = 'basic_user',
  COORDINATOR_ADMIN = 'coordinator_admin',
}

export enum UserStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  BANNED = 'banned',
}

export enum EventType {
  MATCH = 'match',
  REHEARSAL = 'rehearsal',
  CARAVAN = 'caravan',
  MEETING = 'meeting',
  OTHER = 'other',
}

export enum VotingStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  CLOSED = 'closed',
}

export enum DocumentCategory {
  CONSTITUTION = 'constitution',
  POLICIES = 'policies',
  LEGAL = 'legal',
  TAX = 'tax',
  TRANSPARENCY = 'transparency',
  OTHER = 'other',
}

export enum InventoryType {
  FLAG = 'flag',
  INSTRUMENT = 'instrument',
  BANNER = 'banner',
  OTHER = 'other',
}

export enum ConditionStatus {
  EXCELLENT = 'excellent',
  GOOD = 'good',
  FAIR = 'fair',
  POOR = 'poor',
}

export interface User {
  id: string;
  email: string;
  phone: string | null;
  full_name: string;
  photo_url: string | null;
  /** Ruta en Storage (bucket fan-verification) para validar hincha de Inter Bogotá. */
  fan_verification_storage_path: string | null;
  member_id: string;
  join_date: string;
  role: UserRole;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface MemberProfile {
  id: string;
  user_id: string;
  bio: string | null;
  position: string | null;
  seniority_level: number;
  preferences: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface MembershipCard {
  user_id: string;
  member_id: string;
  full_name: string;
  photo_url: string | null;
  join_date: string;
  role: UserRole;
  qr_data: string;
}

export interface BarraGalleryItem {
  id: string;
  storage_path: string;
  caption: string | null;
  sort_order: number;
  created_by: string | null;
  created_at: string;
}

export type ContributionProvider = 'stripe' | 'mercadopago';

/** Aporte visible en transparencia (área privada / resúmenes). */
export interface ContributionTransparency {
  id: string;
  user_id: string | null;
  amount_cents: number;
  currency: string;
  status: string;
  provider: ContributionProvider;
  donor_public_name: string | null;
  created_at: string;
}

/** Gasto documentado por coordinación (factura / comprobante). */
export interface FinanceExpense {
  id: string;
  title: string;
  description: string | null;
  amount_cents: number;
  expense_date: string;
  related_contribution_id: string | null;
  receipt_storage_path: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export type FinanceInitiativeKind = 'recibimiento' | 'bandera' | 'otro';
export type FinanceInitiativeStatus = 'active' | 'closed';

export interface FinanceInitiative {
  id: string;
  title: string;
  kind: FinanceInitiativeKind;
  description: string | null;
  status: FinanceInitiativeStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface FinanceInitiativeInflow {
  id: string;
  initiative_id: string;
  member_user_id: string | null;
  contributor_name: string | null;
  amount_cents: number;
  received_at: string;
  notes: string | null;
  created_by: string;
  created_at: string;
}

export interface FinanceInitiativeOutflow {
  id: string;
  initiative_id: string;
  title: string;
  description: string | null;
  amount_cents: number;
  spent_at: string;
  receipt_storage_path: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface FinanceInitiativeDetail extends FinanceInitiative {
  inflows: FinanceInitiativeInflow[];
  outflows: FinanceInitiativeOutflow[];
}

export interface FinanceInitiativeMemberOption {
  id: string;
  full_name: string;
  member_id: string | null;
}

export interface Chant {
  id: string;
  title: string;
  lyrics: string;
  audio_url: string | null;
  video_url: string | null;
  category: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  status: 'approved' | 'pending' | 'rejected';
}

export interface FlagInventory {
  id: string;
  name: string;
  type: InventoryType;
  photo_url: string | null;
  dimensions: string | null;
  manufacturer: string | null;
  condition: ConditionStatus;
  owner: string | null;
  acquisition_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface CalendarEvent {
  id: string;
  event_type: EventType;
  title: string;
  description: string | null;
  date: string;
  location: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface VoteOption {
  id: string;
  label: string;
  image_url: string | null;
  vote_count: number;
  percentage: number;
}

export interface VotingPoll {
  id: string;
  title: string;
  description: string | null;
  type: 'multiple_choice' | 'yes_no';
  options: VoteOption[];
  start_date: string;
  end_date: string;
  quorum_required: number;
  total_votes: number;
  total_members: number;
  status: VotingStatus;
  created_by: string;
  created_at: string;
}

export interface Vote {
  id: string;
  poll_id: string;
  user_id: string;
  selected_option: string;
  voted_at: string;
}

export interface Document {
  id: string;
  title: string;
  category: DocumentCategory;
  file_url: string;
  description: string | null;
  uploaded_by: string;
  uploaded_at: string;
  is_public: boolean;
}

export interface EventAttendance {
  id: string;
  event_id: string;
  user_id: string;
  status: 'attending' | 'not_attending' | 'maybe';
  confirmed_at: string | null;
}

export interface ForumPost {
  id: string;
  user_id: string;
  title: string;
  content: string;
  category: string;
  created_at: string;
  updated_at: string;
  comment_count: number;
  author: User;
}

export interface ForumComment {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  author: User;
}

/** Mensaje del chat en vivo (persistido en Supabase). */
export interface ChatMessage {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  author_name: string;
  author_photo_url: string | null;
  /** Ruta en bucket `chat-images` (si el mensaje incluye imagen). */
  image_storage_path: string | null;
  /** URL pública para mostrar la imagen (derivada de `image_storage_path`). */
  image_url: string | null;
}

/** Integrante activo para panel de presencia (en línea / fuera de línea en el chat). */
export interface ChatMemberSummary {
  id: string;
  full_name: string;
}

export interface ApiResponse<T> {
  data: T | null;
  error: ApiError | null;
  success: boolean;
}

export interface ApiError {
  message: string;
  code: string;
  details?: Record<string, unknown>;
}

export interface PaginationParams {
  page: number;
  limit: number;
  offset: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

/** Fila en `homepage_instagram_embeds` (videos en la home pública). */
export interface HomepageInstagramEmbedRow {
  id: string;
  sort_order: number;
  title: string | null;
  permalink: string;
  created_at: string;
  updated_at: string;
}

export type RaffleStatus = 'open' | 'closed' | 'drawn';
export type RaffleNumberStatus = 'available' | 'pending' | 'reserved';
export type RaffleOrderStatus = 'pending_verification' | 'reserved' | 'rejected';

export interface Raffle {
  id: string;
  title: string;
  description: string | null;
  total_numbers: number;
  price_cents: number;
  lottery_name: string;
  winning_digits: 2 | 3 | 4;
  draw_at: string;
  status: RaffleStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RaffleNumber {
  id: string;
  raffle_id: string;
  number_value: number;
  status: RaffleNumberStatus;
  /** Pre-reserva de vendedor: visible en público, pero comprable con comprobante. */
  pre_reserved?: boolean;
}

export interface RaffleOrder {
  id: string;
  raffle_id: string;
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string | null;
  user_id: string | null;
  payment_storage_path: string | null;
  status: RaffleOrderStatus;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RaffleOrderWithNumbers extends RaffleOrder {
  number_values: number[];
}

export interface RaffleSellerCandidate {
  id: string;
  full_name: string;
  email: string;
  member_id: string;
}

export interface RaffleSellerAssignment {
  id: string;
  raffle_id: string;
  seller_user_id: string | null;
  seller_name: string;
  seller_email: string;
  seller_phone: string | null;
  note: string | null;
  created_at: string;
  number_values: number[];
}

/** Payload de solo lectura para PDF de reserva verificada. */
export interface RaffleReservationReceipt {
  order_id: string;
  buyer_name: string;
  buyer_email: string;
  buyer_phone: string | null;
  number_values: number[];
  requested_number: number;
  reserved_at: string;
  created_at: string;
  raffle: {
    id: string;
    title: string;
    description: string | null;
    total_numbers: number;
    price_cents: number;
    lottery_name: string;
    winning_digits: 2 | 3 | 4;
    draw_at: string;
    status: RaffleStatus;
  };
}
