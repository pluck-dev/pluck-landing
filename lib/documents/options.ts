import type {
  AnnexQuote,
  DocumentAnnex,
  DocumentItem,
  DocumentRow,
  QuoteOption,
  SelectedOption,
} from "@/lib/supabase/types";
import {
  autoPaymentTerms,
  computeTotals,
  formatWon,
  itemAmount,
  planDeposit,
  planOf,
  type PaymentPlan,
} from "./format";

/**
 * 안별 견적 (quote options) and 별첨 (annexes). Client + server safe.
 *
 * A quote is "multi" only with 2+ options in quote_options. With 0/1 the legacy columns
 * (items, subtotal, vat, total, payment_terms) are the one and only option and the
 * document renders exactly like before 0006 (no "A안" label anywhere).
 */

export const OPTION_LETTERS = "ABCDEFGH";

export function optionLetter(i: number) {
  return `${OPTION_LETTERS[i] ?? String(i + 1)}안`;
}

type HasOptions = Pick<DocumentRow, "kind" | "quote_options">;

export function isMultiOption(doc: HasOptions): boolean {
  return doc.kind === "quote" && Array.isArray(doc.quote_options) && doc.quote_options.length >= 2;
}

export function optionsOf(doc: HasOptions): QuoteOption[] {
  return isMultiOption(doc) ? (doc.quote_options as QuoteOption[]) : [];
}

/** Items → priced items, totals, and the 결제 조건 text for a plan (500만원 rule on this option's subtotal). */
export function priceOption(input: {
  id: string;
  name: string;
  summary: string;
  items: Pick<DocumentItem, "name" | "description" | "qty" | "unit" | "unit_price">[];
  payment_plan?: PaymentPlan | null;
  payment_terms: string;
}): QuoteOption {
  const items = input.items.map((item) => ({
    name: item.name,
    description: item.description,
    qty: Math.round(Number(item.qty) * 100) / 100,
    unit: item.unit,
    unit_price: Math.round(Number(item.unit_price)),
    amount: itemAmount(item),
  }));
  const totals = computeTotals(items);
  const plan = input.payment_plan ?? planOf(input.payment_terms, totals.subtotal);
  const payment_terms = plan === "auto" ? autoPaymentTerms(totals.subtotal) : input.payment_terms;
  const deposit = planDeposit(plan, totals.subtotal, payment_terms);
  return {
    id: input.id,
    name: input.name,
    summary: input.summary,
    items,
    ...totals,
    payment_plan: plan,
    ...(deposit === null ? {} : { deposit_percent: deposit }),
    payment_terms,
  };
}

export function selectedOf(option: QuoteOption): SelectedOption {
  return { id: option.id, name: option.name, subtotal: option.subtotal, vat: option.vat, total: option.total };
}

/** The approved option (multi + signed), else null. */
export function approvedOption(doc: Pick<DocumentRow, "kind" | "quote_options" | "selected_option">) {
  if (!isMultiOption(doc) || !doc.selected_option) return null;
  return optionsOf(doc).find((o) => o.id === doc.selected_option!.id) ?? null;
}

/** Totals that represent the document: approved option, else the legacy columns. */
export function effectiveTotals(doc: Pick<DocumentRow, "kind" | "quote_options" | "selected_option" | "subtotal" | "vat" | "total">) {
  const chosen = approvedOption(doc);
  if (chosen) return { subtotal: chosen.subtotal, vat: chosen.vat, total: chosen.total };
  return { subtotal: doc.subtotal, vat: doc.vat, total: doc.total };
}

export function totalRange(doc: Pick<DocumentRow, "kind" | "quote_options" | "total">): [number, number] {
  const opts = optionsOf(doc);
  if (!opts.length) return [doc.total, doc.total];
  const totals = opts.map((o) => o.total);
  return [Math.min(...totals), Math.max(...totals)];
}

/** 3,500,000 → "350만", 3,456,000 → "345.6만", 9,000 → "9,000원". */
export function formatManwon(n: number) {
  const v = Math.round(Number(n) || 0);
  if (Math.abs(v) < 10000) return formatWon(v);
  const man = v / 10000;
  const rounded = Math.round(man * 10) / 10;
  return `${rounded.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만`;
}

/** Admin list "합계" cell: approved option's total, a range while undecided, else the total. */
export function listTotalLabel(doc: Pick<DocumentRow, "kind" | "quote_options" | "selected_option" | "subtotal" | "vat" | "total">) {
  if (!isMultiOption(doc)) return formatWon(doc.total);
  const chosen = approvedOption(doc);
  if (chosen) return formatWon(chosen.total);
  const [lo, hi] = totalRange(doc);
  return lo === hi ? formatWon(lo) : `${formatManwon(lo)}~${formatManwon(hi)}`;
}

/** Sort key for the list's 합계 column. */
export function listTotalValue(doc: Pick<DocumentRow, "kind" | "quote_options" | "selected_option" | "subtotal" | "vat" | "total">) {
  if (!isMultiOption(doc)) return doc.total;
  return approvedOption(doc)?.total ?? totalRange(doc)[0];
}

// ---------------------------------------------------------------------------
// 별첨 (annexes)
// ---------------------------------------------------------------------------

export const ANNEX_MAX = 20;

export const SCOPE_TEMPLATE = [
  "## 1. 범위",
  "- 예: 반응형 웹사이트 (메인 포함 8개 화면)",
  "- 예: 관리자 페이지 (게시판, 문의 관리)",
  "",
  "## 2. 제외 범위",
  "- 예: 문구·사진 등 콘텐츠 제작, 호스팅·도메인 비용",
  "",
  "## 3. 산출물",
  "- 예: 소스코드 일체, 관리자 사용 설명서",
  "",
  "## 4. 일정",
  "| 단계 | 기간 | 내용 |",
  "| --- | --- | --- |",
  "| 기획·설계 | 1주 |  |",
  "| 디자인 | 2주 |  |",
  "| 개발 | 4주 |  |",
  "| 검수·오픈 | 1주 |  |",
].join("\n");

export type AnnexPreset = "quote" | "scope" | "blank";

export const ANNEX_PRESET_LABELS: Record<AnnexPreset, string> = {
  quote: "견적서 첨부",
  scope: "과업 범위서",
  blank: "빈 페이지",
};

/**
 * Snapshot of a quote (one option of it) for a "견적서 첨부" annex. `source` is the linked
 * quote, or the contract itself (its own 견적 내역) when there is no quote.
 */
export function annexQuoteFrom(source: DocumentRow, optionId: string | null): AnnexQuote {
  const opts = optionsOf(source);
  const option =
    opts.find((o) => o.id === optionId) ??
    (source.selected_option ? opts.find((o) => o.id === source.selected_option!.id) : undefined) ??
    null;
  const base = option ?? source;
  return {
    quote_id: source.kind === "quote" ? source.id : null,
    number: source.number,
    version: source.version,
    title: source.title,
    option_id: option?.id ?? null,
    option_name: option?.name ?? null,
    items: base.items,
    subtotal: base.subtotal,
    vat: base.vat,
    total: base.total,
    payment_terms: source.kind === "quote" ? base.payment_terms : "",
  };
}

export function newAnnexId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function annexHeading(index: number, title: string) {
  return `별첨 ${index + 1}. ${title || "제목 없음"}`;
}

export function cleanAnnexes(list: unknown): DocumentAnnex[] {
  return Array.isArray(list) ? (list as DocumentAnnex[]) : [];
}

/** "B안 · 확장" → "B안" (the part before " · "). */
export function optionShort(name: string) {
  return (name.split(/\s*·\s*/)[0] || name).trim();
}

/** Korean particle 으로/로 for the option's short name: "B안으로", "플랜으로", "A로". */
export function withRo(name: string) {
  const word = optionShort(name);
  const last = word.charCodeAt(word.length - 1);
  if (last >= 0xac00 && last <= 0xd7a3) {
    const jong = (last - 0xac00) % 28;
    return `${word}${jong === 0 || jong === 8 ? "로" : "으로"}`;
  }
  return `${word}(으)로`;
}
