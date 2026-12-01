import type {
  Budget,
  InquiryStatus,
  LeadKind,
  LeadStatus,
  ProjectPaymentRow,
  ProjectRow,
  ProjectStatus,
  ProjectType,
  Timeline,
} from "@/lib/supabase/types";

/** 0010 project columns, for rows built in code (optimistic inserts, fixtures). */
export const PROJECT_0010_DEFAULTS = {
  contract_id: null,
  warranty_months: null,
  accepted_on: null,
  warranty_until: null,
  infra_notes: null,
  maintenance_notes: null,
} satisfies Partial<ProjectRow>;

/** 0010 payment columns, for rows built in code. */
export const PAYMENT_0010_DEFAULTS = {
  note: null,
  document_id: null,
  schedule_key: null,
} satisfies Partial<ProjectPaymentRow>;

/**
 * Copy shown after a successful inquiry. Only promise what the team can keep —
 * edit here if the response window changes.
 */
export const INQUIRY_SUCCESS = {
  title: "문의가 접수됐어요",
  body: "영업일 기준 1일 안에 남겨주신 이메일이나 연락처로 답장드릴게요. 급한 일이라면 아래 메일로 한 번 더 알려주세요.",
};

export const projectTypeLabels: Record<ProjectType, string> = {
  website: "웹사이트·홈페이지",
  webapp: "웹 서비스·플랫폼",
  app: "모바일 앱",
  ai_automation: "AI·업무 자동화",
  maintenance: "유지보수·개선",
  other: "기타",
};

export const budgetLabels: Record<Budget, string> = {
  under_3m: "300만원 미만",
  "3m_10m": "300~1000만원",
  "10m_30m": "1000~3000만원",
  over_30m: "3000만원 이상",
  undecided: "미정",
};

export const timelineLabels: Record<Timeline, string> = {
  asap: "최대한 빨리",
  within_1m: "1개월 안",
  "1m_3m": "1~3개월",
  after_3m: "3개월 이후",
  flexible: "일정 협의",
};

export const inquiryStatusLabels: Record<InquiryStatus, string> = {
  new: "신규",
  contacted: "연락함",
  quoted: "견적 전달",
  won: "수주",
  lost: "무산",
  on_hold: "보류",
};

export const projectStatusLabels: Record<ProjectStatus, string> = {
  planning: "기획",
  contract: "계약",
  in_progress: "진행 중",
  review: "검수",
  done: "완료",
  maintenance: "유지보수",
  paused: "중단",
};

export const leadStatusLabels: Record<LeadStatus, string> = {
  new: "미연락",
  contacted: "연락함",
  replied: "답장 받음",
  won: "수주",
  lost: "무산",
  skip: "제외",
};

export const leadKindLabels: Record<LeadKind, string> = {
  lead: "리드",
  competitor: "경쟁업체",
};

/** Statuses counted as "진행 중" on the dashboard. */
export const ACTIVE_PROJECT_STATUSES: ProjectStatus[] = [
  "contract",
  "in_progress",
  "review",
];

/** Statuses whose contract amount counts toward 수주 금액 (planning = not signed yet). */
export const BOOKED_PROJECT_STATUSES: ProjectStatus[] = [
  "contract",
  "in_progress",
  "review",
  "done",
  "maintenance",
  "paused",
];

export const ATTACHMENT_BUCKET = "inquiry-files";
export const MAX_ATTACHMENTS = 3;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_REFERENCE_URLS = 5;
export const INQUIRY_RATE_LIMIT_PER_HOUR = 5;

/** Extension → MIME. The bucket's allowed_mime_types list must match. */
export const ATTACHMENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

export const ATTACHMENT_ACCEPT = Object.keys(ATTACHMENT_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

export function attachmentMime(fileName: string) {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return ATTACHMENT_TYPES[ext] ?? null;
}

export const SOURCE_COOKIE = "pluck_src";

/** Chips on the /lp/start ad landing page → the shared project_type column. */
export const START_WANTS = {
  website: { label: "홈페이지·쇼핑몰", type: "website" },
  app: { label: "앱", type: "app" },
  system: { label: "관리자·업무 시스템", type: "webapp" },
  automation: { label: "키오스크·자동화", type: "ai_automation" },
  other: { label: "기타", type: "other" },
} as const satisfies Record<string, { label: string; type: ProjectType }>;
export type StartWant = keyof typeof START_WANTS;
/** Marks inquiries from the ad landing page (inquiries.source.form). */
export const START_FORM_SOURCE = "lp-start";
/** Marks inquiries from the 개발비 계산기 landing page. */
export const QUOTE_FORM_SOURCE = "lp-quote";
/** Marks inquiries from the main paid-ad landing page /lp/dev (+ source.variant = ?v=). */
export const DEV_FORM_SOURCE = "lp-dev";
/** Marks inquiries from the 상세페이지형 ad landing page /lp/go. */
export const GO_FORM_SOURCE = "lp-go";
/** /lp/dev headline variants (?v=). The first one is the default. */
export const DEV_VARIANTS = ["price", "work", "solo"] as const;
export type DevVariant = (typeof DEV_VARIANTS)[number];
export function devVariantOf(value: unknown): DevVariant {
  return DEV_VARIANTS.find((variant) => variant === value) ?? DEV_VARIANTS[0];
}

/** Admin/Discord label per public form tag (inquiries.source.form). */
export const FORM_LABELS: Record<string, string> = {
  [START_FORM_SOURCE]: "이벤트 페이지",
  [QUOTE_FORM_SOURCE]: "견적 계산기",
  [DEV_FORM_SOURCE]: "광고 LP",
  [GO_FORM_SOURCE]: "광고 LP · 상세페이지형",
};

/** "광고 LP · v=price" for /lp/dev, the plain label for other forms, null for /contact. */
export function formLabel(source: { form?: string; variant?: string }) {
  const label = source.form ? FORM_LABELS[source.form] : undefined;
  if (!label) return null;
  return source.variant ? `${label} · v=${source.variant}` : label;
}

const won = new Intl.NumberFormat("ko-KR");
export function formatWon(value: number | null | undefined) {
  return `${won.format(Math.round(value ?? 0))}원`;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
