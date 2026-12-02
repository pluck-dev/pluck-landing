import type {
  DocumentItem,
  DocumentKind,
  DocumentProvider,
  DocumentStatus,
} from "@/lib/supabase/types";

/** Shared by the admin editor, the public page and the PDF (client + server safe). */

export const VAT_RATE = 0.1;

export const kindLabels: Record<DocumentKind, string> = {
  quote: "견적서",
  contract: "계약서",
};

export const statusLabels: Record<DocumentStatus, string> = {
  draft: "작성 중",
  sent: "발송",
  viewed: "열람",
  signed: "서명 완료",
  void: "무효",
};

/** Quote wording for the same states (sign = 승인). */
export const quoteStatusLabels: Record<DocumentStatus, string> = {
  ...statusLabels,
  signed: "승인 완료",
};

export function statusLabel(kind: DocumentKind, status: DocumentStatus) {
  return (kind === "quote" ? quoteStatusLabels : statusLabels)[status];
}

/**
 * PLUCK's provider block. 사업자등록번호 and 주소 are deliberately empty: the owner
 * fills them in /admin/documents/settings (the DB row wins over these defaults).
 */
export const DEFAULT_PROVIDER: DocumentProvider = {
  company_name: "플럭(PLUCK)",
  representative: "심재형",
  email: "admin@pluck.co.kr",
  phone: "010-7791-6041",
  address: "",
  business_number: "",
};

/**
 * 입금 계좌 as printed (paper) and written into 제6조: "OO은행 123-456-789, 예금주 플럭(PLUCK)".
 * "" when the bank or the number is missing (old snapshots have neither → nothing printed).
 */
export function bankAccountText(p: Pick<DocumentProvider, "bank_name" | "bank_account" | "bank_holder"> | null | undefined) {
  const bank = p?.bank_name?.trim() ?? "";
  const account = p?.bank_account?.trim() ?? "";
  if (!bank || !account) return "";
  const holder = p?.bank_holder?.trim() ?? "";
  return holder ? `${bank} ${account}, 예금주 ${holder}` : `${bank} ${account}`;
}

/**
 * 0013 기본 견적 조건 (document_settings.quote_terms default — keep identical to the migration).
 * Prefilled into a NEW quote's 비고 through quoteTermsText().
 */
export const WARRANTY_TOKEN = "{하자보수 기간}";
export const DEFAULT_QUOTE_TERMS = [
  "- 본 견적은 유효기간까지 유효하며, 이후에는 금액과 일정이 달라질 수 있습니다.",
  "- 견적 금액은 부가가치세 포함 금액입니다.",
  "- 견적 범위에 없는 기능 추가·변경은 별도로 협의합니다.",
  "- 서버·도메인·결제대행(PG)·문자·메일 발송 등 외부 서비스의 가입비와 이용료는 고객 부담이며 견적에 포함되지 않습니다.",
  "- 상품 사진·문구 등 콘텐츠 제작은 포함되지 않습니다.",
  `- 검수 완료 후 ${WARRANTY_TOKEN}간 개발 범위 안의 결함은 무상으로 수정합니다.`,
  "- 소스코드와 저작재산권은 대금 완납 후 인도·이전됩니다.",
  "- 세부 조건은 계약서에 따릅니다.",
].join("\n");

/** Settings terms → 비고 text: "{하자보수 기간}" = "N개월"; with 0 months that line is dropped. */
export function quoteTermsText(terms: string, warrantyMonths: number) {
  const months = Math.max(0, Math.round(Number(warrantyMonths) || 0));
  return terms
    .split("\n")
    .filter((line) => months > 0 || !line.includes(WARRANTY_TOKEN))
    .map((line) => line.split(WARRANTY_TOKEN).join(`${months}개월`))
    .join("\n")
    .trim();
}

/** 플럭 사업자등록증·통장 사본 (document settings files, downloadable from /d/[token]). */
export const PROVIDER_FILE_KINDS = ["business-cert", "bankbook"] as const;
export type ProviderFileKind = (typeof PROVIDER_FILE_KINDS)[number];
export const PROVIDER_FILE_LABELS: Record<ProviderFileKind, string> = {
  "business-cert": "사업자등록증",
  bankbook: "통장 사본",
};

const won = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });

export function formatNumber(n: number) {
  return won.format(Math.round(Number(n) || 0));
}

/** 1,000,000원 */
export function formatWon(n: number) {
  return `${formatNumber(n)}원`;
}

const DIGITS = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const SMALL = ["", "십", "백", "천"];
const LARGE = ["", "만", "억", "조", "경"];

/**
 * 한글 금액 as written on Korean business documents: 일금 오백오십만원정.
 * 1 is spelled out before 십/백/천 (일천, 일백) — the tamper-resistant formal style.
 */
export function koreanAmount(n: number) {
  let value = Math.round(Math.abs(Number(n) || 0));
  if (value === 0) return "일금 영원정";
  const groups: string[] = [];
  let g = 0;
  while (value > 0 && g < LARGE.length) {
    const chunk = value % 10000;
    if (chunk) {
      let text = "";
      const digits = String(chunk).padStart(4, "0");
      for (let i = 0; i < 4; i++) {
        const d = Number(digits[i]);
        if (d) text += DIGITS[d] + SMALL[3 - i];
      }
      groups.unshift(text + LARGE[g]);
    }
    value = Math.floor(value / 10000);
    g++;
  }
  return `일금 ${groups.join("")}원정`;
}

export function itemAmount(item: Pick<DocumentItem, "qty" | "unit_price">) {
  return Math.round((Number(item.qty) || 0) * (Number(item.unit_price) || 0));
}

export function computeTotals(items: Pick<DocumentItem, "qty" | "unit_price">[]) {
  const subtotal = items.reduce((sum, item) => sum + itemAmount(item), 0);
  // 원 단위 절사 (부가세는 공급가액의 10%, 1원 미만 버림).
  const vat = Math.floor(subtotal * VAT_RATE);
  return { subtotal, vat, total: subtotal + vat };
}

export function todayKst() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 2026년 11월 30일 */
export function longDate(date: string | null | undefined) {
  if (!date) return "";
  const [y, m, d] = date.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "";
  return `${y}년 ${m}월 ${d}일`;
}

const kstDateTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

/** 2026. 11. 30. 14:05:09 (KST) */
export function kstStamp(iso: string | null | undefined) {
  if (!iso) return "";
  return `${kstDateTime.format(new Date(iso))} (KST)`;
}

export function documentNumber(number: string | null, version: number) {
  if (!number) return "번호 발급 전";
  return version > 1 ? `${number} (v${version})` : number;
}

/** A quote whose valid-until date has passed can't be approved any more. */
export function isExpired(kind: DocumentKind, validUntil: string | null, today = todayKst()) {
  return kind === "quote" && Boolean(validUntil) && (validUntil as string) < today;
}

// ---------------------------------------------------------------------------
// 열람 비밀번호: the date the document was sent (KST) as YYYYMMDD.
// A deterministic rule, not a stored secret, so the owner can say "보낸 날짜 8자리예요".
// Weak on its own: it only protects together with the 192-bit link token.
// ---------------------------------------------------------------------------

const kstDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

type PasscodeDoc = {
  kind: DocumentKind;
  sent_at: string | null;
  issue_date: string;
  recipient_business_number?: string | null;
  recipient_phone?: string | null;
};

/** 10 digits of the recipient's 사업자등록번호, or null when it isn't a full number. */
export function businessDigits(value: string | null | undefined) {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length === 10 ? digits : null;
}

/** Last 4 digits of the recipient's phone, or null when there aren't 4 digits. */
export function phoneLast4(value: string | null | undefined) {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length >= 4 ? digits.slice(-4) : null;
}

export type PasscodeKind = "business" | "contract" | "date";

/**
 * Which rule this document's 열람 비밀번호 follows (오너 규칙):
 * - 견적서 + 사업자등록번호 10자리 → 그 10자리 (0009)
 * - 계약서 + 사업자등록번호 + 연락처 → 사업자번호 앞 3자리 + 연락처 끝 4자리 = 7자리 (2026-12-02)
 * - 그 밖에는 보낸 날짜 8자리.
 */
export function passcodeKind(doc: PasscodeDoc): PasscodeKind {
  const brn = businessDigits(doc.recipient_business_number);
  if (doc.kind === "quote" && brn) return "business";
  if (doc.kind === "contract" && brn && phoneLast4(doc.recipient_phone)) return "contract";
  return "date";
}

/** Said next to the code everywhere (admin, share message, link preview). */
export function passcodeHint(doc: PasscodeDoc) {
  const kind = passcodeKind(doc);
  if (kind === "business") return "사업자등록번호 10자리";
  if (kind === "contract") return "사업자등록번호 앞 3자리 + 연락처 끝 4자리";
  return "보낸 날짜 8자리";
}

/** The code itself. Date = sent_at's date in Asia/Seoul (never-sent → issue_date). */
export function documentPasscode(doc: PasscodeDoc) {
  const kind = passcodeKind(doc);
  if (kind === "business") return businessDigits(doc.recipient_business_number) as string;
  if (kind === "contract") {
    return (businessDigits(doc.recipient_business_number) as string).slice(0, 3) + (phoneLast4(doc.recipient_phone) as string);
  }
  const date = doc.sent_at ? kstDate.format(new Date(doc.sent_at)) : doc.issue_date.slice(0, 10);
  return date.replace(/-/g, "");
}

/** Ready-to-paste message for the client (카톡·문자). */
export function shareMessage(doc: PasscodeDoc, url: string) {
  return `${kindLabels[doc.kind]} 링크: ${url}\n열람 비밀번호: ${documentPasscode(doc)} (${passcodeHint(doc)})`;
}

// ---------------------------------------------------------------------------
// 결제 조건 (오너 규칙): 공급가(VAT 별도) 500만원 미만 = 선금 100%, 이상 = 기본 50/50.
// 70/30, 50/50 은 협의로 고를 수 있다.
// ---------------------------------------------------------------------------

export const FULL_PREPAY_UNDER = 5_000_000;

export type PaymentPlan = "auto" | "100" | "70" | "50" | "custom";

export const PAYMENT_TERMS: Record<100 | 70 | 50, string> = {
  100: "계약 시 개발비 전액(100%) 선금 지급",
  70: "계약 시 선금 70%, 검수 완료 후 잔금 30%",
  50: "계약 시 선금 50%, 검수 완료 후 잔금 50%",
};

export const PAYMENT_PLAN_LABELS: Record<PaymentPlan, string> = {
  auto: "자동(금액 기준)",
  "100": "선금 100%",
  "70": "선금 70% · 잔금 30%",
  "50": "선금 50% · 잔금 50%",
  custom: "직접 입력",
};

export function autoDepositPercent(subtotal: number): 100 | 50 {
  return Number(subtotal) < FULL_PREPAY_UNDER ? 100 : 50;
}

export function autoPaymentTerms(subtotal: number) {
  return PAYMENT_TERMS[autoDepositPercent(subtotal)];
}

/** Deposit % implied by a plan, or (custom text) read from the wording. */
export function planDeposit(plan: PaymentPlan, subtotal: number, text: string): number | null {
  if (plan === "auto") return autoDepositPercent(subtotal);
  if (plan === "custom") return depositFromTerms(text);
  return Number(plan);
}

/** "전액" / "선금 70%" → 100 / 70. null when the wording doesn't say. */
export function depositFromTerms(text: string): number | null {
  const t = text.replace(/\s+/g, " ");
  if (/전액|100\s*%/.test(t)) return 100;
  const m = t.match(/선금\s*(\d{1,3})\s*%/);
  if (m) {
    const n = Number(m[1]);
    return n >= 0 && n <= 100 ? n : null;
  }
  return null;
}

/** Earlier builds auto-filled this wording; treat it as "not edited by hand". */
const LEGACY_AUTO = /^계약 시 선금 \d{1,3}%, 검수 완료 후 잔금 \d{1,3}% \(세금계산서 발행\)$/;

/** Which select option an existing quote's terms correspond to. */
export function planOf(text: string, subtotal: number, stored?: PaymentPlan | null): PaymentPlan {
  if (stored && stored in PAYMENT_PLAN_LABELS) return stored;
  const t = text.trim();
  if (!t || t === autoPaymentTerms(subtotal) || LEGACY_AUTO.test(t)) return "auto";
  for (const p of [100, 70, 50] as const) if (t === PAYMENT_TERMS[p]) return String(p) as PaymentPlan;
  return "custom";
}
