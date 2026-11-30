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
