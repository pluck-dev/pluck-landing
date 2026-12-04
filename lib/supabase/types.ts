/**
 * Hand-written to match supabase/migrations/0001_crm.sql + 0003_leads.sql + 0004_lead_contacts.sql
 * + 0005_documents.sql + 0006_document_options_annexes.sql + 0007_document_revisions.sql
 * + 0010_project_hub.sql.
 * Change both together (or regenerate with `supabase gen types typescript`).
 */

export const PROJECT_TYPES = [
  "website",
  "webapp",
  "app",
  "ai_automation",
  "maintenance",
  "other",
] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];

export const BUDGETS = [
  "under_3m",
  "3m_10m",
  "10m_30m",
  "over_30m",
  "undecided",
] as const;
export type Budget = (typeof BUDGETS)[number];

export const TIMELINES = [
  "asap",
  "within_1m",
  "1m_3m",
  "after_3m",
  "flexible",
] as const;
export type Timeline = (typeof TIMELINES)[number];

export const INQUIRY_STATUSES = [
  "new",
  "contacted",
  "quoted",
  "won",
  "lost",
  "on_hold",
] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const PROJECT_STATUSES = [
  "planning",
  "contract",
  "in_progress",
  "review",
  "done",
  "maintenance",
  "paused",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/** 0010 added 선금 (the contract wording; rows made from a signed contract use it). */
export const PAYMENT_LABELS = ["선금", "계약금", "중도금", "잔금", "유지보수", "기타"] as const;
export type PaymentLabel = (typeof PAYMENT_LABELS)[number];

export const ACTIVITY_ENTITIES = [
  "inquiry",
  "client",
  "project",
  "task",
  "payment",
  "lead",
] as const;
export type ActivityEntity = (typeof ACTIVITY_ENTITIES)[number];

export const LEAD_STATUSES = ["new", "contacted", "replied", "won", "lost", "skip"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_KINDS = ["lead", "competitor"] as const;
export type LeadKind = (typeof LEAD_KINDS)[number];

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type InquiryAttachment = {
  path: string;
  name: string;
  size: number;
  type: string;
};

export type InquirySource = {
  utm?: Record<string, string>;
  referrer?: string;
  landing?: string;
  page?: string;
  first_seen?: string;
  /** Which public form sent it, when not /contact (e.g. "lp-start" = ad landing page). */
  form?: string;
  /** Ad headline variant on /lp/dev (?v=price|work|solo). */
  variant?: string;
  /** /lp/go 10% coupon the visitor opened (format-checked code + browser issue time). */
  coupon?: { code: string; issued_at?: string };
  /** First visit ever (components/source-tracker.tsx). */
  first_touch?: InquiryTouch;
  /** Latest visit with ad params (UTM, Naver n_*, fbclid, gclid) or an external referrer. */
  last_touch?: InquiryTouch;
};

export type InquiryTouch = {
  at: string;
  landing: string;
  referrer?: string;
  params?: Record<string, string>;
};

export type AdminRow = { email: string; created_at: string };

export type InquiryRow = {
  id: string;
  created_at: string;
  name: string;
  company: string | null;
  email: string;
  phone: string | null;
  project_type: ProjectType;
  budget: Budget | null;
  timeline: Timeline | null;
  message: string;
  reference_urls: string[];
  attachments: InquiryAttachment[];
  source: InquirySource;
  status: InquiryStatus;
  admin_memo: string | null;
  consent_privacy: boolean;
  ip_hash: string | null;
  user_agent: string | null;
};

export type ClientRow = {
  id: string;
  created_at: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  memo: string | null;
  /** 0014: 관리자 목록에서만 숨김. */
  hidden_at?: string | null;
};

export type ProjectRow = {
  id: string;
  created_at: string;
  client_id: string;
  inquiry_id: string | null;
  name: string;
  type: ProjectType;
  status: ProjectStatus;
  start_date: string | null;
  due_date: string | null;
  contract_amount: number;
  paid_amount: number;
  repo_url: string | null;
  live_url: string | null;
  notes: string | null;
  // 0010 (undefined until the migration is applied → treat as null)
  /** The signed contract this project was made from / synced with. */
  contract_id: string | null;
  warranty_months: number | null;
  /** 검수 완료일: warranty runs from here (falls back to due_date). */
  accepted_on: string | null;
  warranty_until: string | null;
  infra_notes: string | null;
  maintenance_notes: string | null;
  /** 0014: 관리자 목록에서만 숨김. */
  hidden_at?: string | null;
};

export type ProjectTaskRow = {
  id: string;
  created_at: string;
  project_id: string;
  title: string;
  done: boolean;
  due_date: string | null;
  sort: number;
};

export type ProjectPaymentRow = {
  id: string;
  created_at: string;
  project_id: string;
  label: PaymentLabel;
  amount: number;
  due_date: string | null;
  paid_at: string | null;
  // 0010
  note: string | null;
  /** Contract that created the row (schedule_key = "<contract id>:deposit" | ":balance"). */
  document_id: string | null;
  schedule_key: string | null;
};

/** Outbound prospects. Text columns are kept as scraped (quality 상/중/하, freshness A/B/C). */
export type LeadRow = {
  id: string;
  created_at: string;
  updated_at: string;
  campaign: string;
  kind: LeadKind;
  source: string | null;
  category: string | null;
  system_type: string | null;
  title: string | null;
  summary: string | null;
  region: string | null;
  budget: string | null;
  posted_at: string | null;
  recruit_status: string | null;
  quality: string | null;
  freshness: string | null;
  url: string | null;
  status: LeadStatus;
  memo: string | null;
  company: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  contact_form_url: string | null;
  agency: string | null;
  signals: string[];
};

export type ActivityLogRow = {
  id: string;
  created_at: string;
  actor: string;
  entity: ActivityEntity;
  entity_id: string;
  action: string;
  detail: Json;
};

// ---------------------------------------------------------------------------
// 0005_documents.sql: 견적서·계약서
// ---------------------------------------------------------------------------

export const DOCUMENT_KINDS = ["quote", "contract"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const DOCUMENT_STATUSES = ["draft", "sent", "viewed", "signed", "void"] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export type DocumentItem = {
  name: string;
  description: string;
  qty: number;
  unit: string;
  unit_price: number;
  amount: number;
};

export type DocumentOptions = {
  /** Contract: 선금 %. Quote: the % implied by its payment plan (carried into the contract). */
  deposit_percent?: number;
  /** Quote only: 결제 조건 select (auto = 500만원 기준). */
  payment_plan?: "auto" | "100" | "70" | "50" | "custom";
  warranty_months?: number;
  court?: string;
  /** Contract made from a multi-option quote: which 안 it was built from. */
  quote_option?: { id: string; name: string } | null;
  /** Contract: template key (lib/documents/template.ts) and its inputs, for 템플릿 다시 넣기. */
  template?: "sw" | "web" | "maintenance" | "change";
  design_rounds?: number;
  monthly_fee?: number;
  included_hours?: number;
  original_contract?: string;
  original_date?: string | null;
  /** Quote (0013): 예상 기간 (작업·납품 기간), free text like "착수 후 약 3개월". */
  duration?: string;
};

// 0006_document_options_annexes.sql -------------------------------------------

/** One 안 (A안, B안…) of a quote. Totals and terms are computed on the server. */
export type QuoteOption = {
  id: string;
  /** "A안 · 기본" */
  name: string;
  summary: string;
  items: DocumentItem[];
  subtotal: number;
  vat: number;
  total: number;
  payment_plan: "auto" | "100" | "70" | "50" | "custom";
  deposit_percent?: number;
  payment_terms: string;
  /** 0013: this 안's 예상 기간 (overrides the quote-level options.duration on its block). */
  duration?: string;
};

/** The option the client approved (set once, while signing). */
export type SelectedOption = {
  id: string;
  name: string;
  subtotal: number;
  vat: number;
  total: number;
};

/** "견적서 첨부" annex content, refreshed on every draft save and frozen when sent. */
export type AnnexQuote = {
  /** Source quote; null = the contract's own 견적 내역 (items). */
  quote_id: string | null;
  number: string | null;
  version: number;
  title: string;
  option_id: string | null;
  option_name: string | null;
  items: DocumentItem[];
  subtotal: number;
  vat: number;
  total: number;
  payment_terms: string;
};

export type DocumentAnnex = {
  id: string;
  /** Printed as "별첨 n. {title}". */
  title: string;
  kind: "text" | "quote";
  /** Light markdown (same format as the contract body). For kind quote: optional note above the table. */
  body: string;
  quote?: AnnexQuote | null;
};

/** Provider (PLUCK) block as printed; frozen into documents.provider on send. */
export type DocumentProvider = {
  company_name: string;
  representative: string;
  email: string;
  phone: string;
  address: string;
  business_number: string;
  /** 0011 입금 계좌. Absent in snapshots of documents sent before 0011 (= no account printed). */
  bank_name?: string;
  bank_account?: string;
  bank_holder?: string;
  /** 0013 업태·종목. Absent in older snapshots (= rows not printed). */
  business_type?: string;
  business_item?: string;
};

export type DocumentRow = {
  id: string;
  created_at: string;
  updated_at: string;
  kind: DocumentKind;
  number: string | null;
  version: number;
  status: DocumentStatus;
  client_id: string | null;
  project_id: string | null;
  quote_id: string | null;
  supersedes_id: string | null;
  superseded_by: string | null;
  title: string;
  recipient_company: string;
  recipient_name: string;
  recipient_email: string;
  recipient_phone: string;
  recipient_address: string;
  /** 견적서 열람 비밀번호(10자리)로 쓰는 받는 회사 사업자등록번호. 0009. */
  recipient_business_number: string;
  issue_date: string;
  valid_until: string | null;
  term_start: string | null;
  term_end: string | null;
  items: DocumentItem[];
  subtotal: number;
  vat: number;
  total: number;
  currency: "KRW";
  notes: string;
  payment_terms: string;
  body: string;
  /** 0007: number of applied 문구 수정 (accepted document_revisions). 0 = as sent. */
  body_revision: number;
  options: DocumentOptions;
  /** 0006: [] for none. Part of the content (frozen on send, hashed on sign). */
  annexes: DocumentAnnex[];
  /** 0006: null = single option (the legacy items/totals columns). 2+ = 안별 견적. */
  quote_options: QuoteOption[] | null;
  /** 0006: set once when a multi-option quote is approved. */
  selected_option: SelectedOption | null;
  provider: DocumentProvider | null;
  public_token: string;
  view_count: number;
  sent_at: string | null;
  viewed_at: string | null;
  last_viewed_at: string | null;
  signed_at: string | null;
  voided_at: string | null;
  /** 0012: 목록에서 숨김(서명된 문서는 지우지 않고 숨긴다). */
  archived_at?: string | null;
  content_hash: string | null;
  signed_snapshot: Json | null;
};

export type DocumentSettingsRow = DocumentProvider & {
  id: number;
  updated_at: string;
  signature_path: string | null;
  deposit_percent: number;
  warranty_months: number;
  court: string;
  quote_valid_days: number;
  /** 0011: 입금 계좌 ('' until set) + 사업자등록증·통장 사본 paths in document-files. */
  bank_name: string;
  bank_account: string;
  bank_holder: string;
  business_cert_path: string | null;
  bankbook_path: string | null;
  /** 0013: 업태·종목 ('' until set) + 새 견적서 비고에 채우는 기본 견적 조건. */
  business_type: string;
  business_item: string;
  quote_terms: string;
};

export type DocumentSignatureRow = {
  id: string;
  created_at: string;
  document_id: string;
  role: "client" | "provider";
  signer_name: string;
  signer_title: string;
  image_path: string;
  signed_at: string;
  ip: string | null;
  user_agent: string | null;
  content_hash: string;
};

export type DocumentEventKind = "view" | "sign" | "sign_failed" | "pdf" | "sent" | "void" | "version" | "revision";

export type DocumentEventRow = {
  id: string;
  created_at: string;
  document_id: string | null;
  kind: DocumentEventKind;
  ip_hash: string | null;
  user_agent: string | null;
  detail: Json;
};

// 0007_document_revisions.sql: 계약서 문구 수정 제안 → 상대 확인 ---------------------

export type RevisionParty = "client" | "provider";
export type RevisionStatus = "pending" | "accepted" | "rejected" | "withdrawn" | "superseded";

export type DocumentRevisionRow = {
  id: string;
  created_at: string;
  document_id: string;
  /** 1..n per document (assigned by the insert trigger). */
  seq: number;
  author: RevisionParty;
  author_name: string;
  body_before: string;
  body_after: string;
  memo: string;
  status: RevisionStatus;
  decided_by: RevisionParty | null;
  decided_at: string | null;
  decision_memo: string;
  ip_hash: string | null;
  user_agent: string | null;
};

// 0010_project_hub.sql: 프로젝트 허브 -------------------------------------------------

export const LINK_KINDS = ["repo", "live", "staging", "admin", "design", "drive", "analytics", "docs", "other"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export type ProjectLinkRow = {
  id: string;
  created_at: string;
  project_id: string;
  kind: LinkKind;
  label: string;
  url: string;
  sort: number;
};

export const RENEWAL_KINDS = ["domain", "ssl", "hosting", "app_store", "saas", "other"] as const;
export type RenewalKind = (typeof RENEWAL_KINDS)[number];
export type AccountOwner = "client" | "pluck";

export type ProjectRenewalRow = {
  id: string;
  created_at: string;
  updated_at: string;
  project_id: string;
  kind: RenewalKind;
  label: string;
  expires_on: string;
  auto_renew: boolean;
  owner: AccountOwner;
  notes: string | null;
};

export const NOTE_KINDS = ["meeting", "work", "call", "memo"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export type ProjectNoteRow = {
  id: string;
  created_at: string;
  project_id: string;
  author: string;
  kind: NoteKind;
  happened_on: string;
  body: string;
};

export const CREDENTIAL_SERVICES = [
  "google",
  "supabase",
  "github",
  "vercel",
  "aws",
  "domain",
  "hosting",
  "app_store",
  "other",
] as const;
export type CredentialService = (typeof CREDENTIAL_SERVICES)[number];

/** Full row — server only. The browser only ever gets CredentialView (no secret_* columns). */
export type ProjectCredentialRow = {
  id: string;
  created_at: string;
  updated_at: string;
  project_id: string;
  service: CredentialService;
  label: string;
  login_id: string | null;
  url: string | null;
  notes: string | null;
  owner: AccountOwner;
  secret_ciphertext: string | null;
  secret_iv: string | null;
  secret_tag: string | null;
  key_version: number | null;
};

export type CredentialEventAction = "create" | "update" | "delete" | "reveal" | "copy";

export type ProjectCredentialEventRow = {
  id: string;
  created_at: string;
  credential_id: string | null;
  project_id: string;
  actor: string;
  action: CredentialEventAction;
  detail: Json;
};

export type DocumentCounterRow = { kind: DocumentKind; year: number; last: number };

/** Insert = Row with server defaults optional. */
type Insertable<Row, Required extends keyof Row> = Pick<Row, Required> &
  Partial<Omit<Row, Required>>;

type Table<Row, Required extends keyof Row, Relationships = []> = {
  Row: Row;
  Insert: Insertable<Row, Required>;
  Update: Partial<Row>;
  Relationships: Relationships;
};

export type Database = {
  __InternalSupabase: { PostgrestVersion: "12" };
  public: {
    Tables: {
      admins: Table<AdminRow, "email">;
      inquiries: Table<
        InquiryRow,
        "name" | "email" | "project_type" | "message"
      >;
      clients: Table<ClientRow, "name">;
      projects: Table<
        ProjectRow,
        "client_id" | "name",
        [
          {
            foreignKeyName: "projects_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_inquiry_id_fkey";
            columns: ["inquiry_id"];
            isOneToOne: false;
            referencedRelation: "inquiries";
            referencedColumns: ["id"];
          },
        ]
      >;
      project_tasks: Table<
        ProjectTaskRow,
        "project_id" | "title",
        [
          {
            foreignKeyName: "project_tasks_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ]
      >;
      project_payments: Table<
        ProjectPaymentRow,
        "project_id" | "label" | "amount",
        [
          {
            foreignKeyName: "project_payments_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ]
      >;
      leads: Table<LeadRow, never>;
      activity_log: Table<
        ActivityLogRow,
        "actor" | "entity" | "entity_id" | "action"
      >;
      document_settings: Table<DocumentSettingsRow, never>;
      document_counters: Table<DocumentCounterRow, "kind" | "year">;
      documents: Table<DocumentRow, "kind">;
      document_signatures: Table<
        DocumentSignatureRow,
        "document_id" | "role" | "signer_name" | "image_path" | "content_hash"
      >;
      document_events: Table<DocumentEventRow, "kind">;
      document_revisions: Table<
        DocumentRevisionRow,
        "document_id" | "seq" | "author" | "body_before" | "body_after"
      >;
      project_links: Table<ProjectLinkRow, "project_id" | "label" | "url">;
      project_renewals: Table<ProjectRenewalRow, "project_id" | "label" | "expires_on">;
      project_notes: Table<ProjectNoteRow, "project_id" | "author" | "body">;
      project_credentials: Table<ProjectCredentialRow, "project_id" | "label">;
      project_credential_events: Table<ProjectCredentialEventRow, "project_id" | "actor" | "action">;
    };
    Views: { [_ in never]: never };
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean };
      purge_expired_inquiries: { Args: Record<string, never>; Returns: number };
      document_revision_accept: {
        Args: { p_revision: string; p_decided_by: RevisionParty; p_decision_memo: string; p_content_hash: string | null };
        Returns: number;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
