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
  duration?: string;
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
    // 0013 안별 예상 기간: only stored when set (older options have none).
    ...(input.duration?.trim() ? { duration: input.duration.trim() } : {}),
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

export const REQUIREMENTS_TEMPLATE = [
  "아래 기능 목록을 기준으로 개발하고 검수한다. 우선순위가 '필수'인 항목이 이번 계약 범위이며, '선택'은 일정과 예산에 따라 협의한다.",
  "| 번호 | 구분 | 기능 | 상세 설명 | 우선순위 |",
  "| --- | --- | --- | --- | --- |",
  "| 1 | 회원 | 회원가입·로그인 | 예: 이메일 가입, 카카오 로그인 | 필수 |",
  "| 2 | 회원 | 비밀번호 찾기 | 예: 이메일 인증으로 재설정 | 필수 |",
  "| 3 | 메인 | 메인 화면 | 예: 배너, 주요 메뉴 바로가기 | 필수 |",
  "| 4 | 관리자 | 회원 관리 | 예: 목록·검색·상태 변경 | 필수 |",
  "| 5 |  |  |  | 선택 |",
  "",
  "## 비기능 요구사항",
  "- 지원 환경: 최신 크롬·사파리·엣지, 모바일 화면 대응",
  "- 보안: 비밀번호 암호화 저장, 관리자 페이지 접근 제한",
  "- 성능: 일반적인 사용량에서 주요 화면 3초 이내 표시",
].join("\n");

export const SCHEDULE_TEMPLATE = [
  "| 단계 | 기간 | 주요 작업 | 산출물 | \"갑\" 확인 |",
  "| --- | --- | --- | --- | --- |",
  "| 기획 | 1주 | 요구사항 정리, 화면 설계 | 요구사항 정의서, 화면 설계서 | 5영업일 이내 |",
  "| 디자인 | 2주 | 주요 화면 시안, 수정 반영 | 디자인 시안 | 수정 의견 한 번에 전달 |",
  "| 개발 | 4주 | 화면·기능·관리자 구현 | 테스트 서버 | 중간 시연 |",
  "| 테스트·검수 | 1주 | 결함 수정, 검수 | 검수 체크리스트 | 7일 이내 |",
  "| 오픈 | 1주 | 배포, 관리자 교육 | 운영 서비스, 소스코드 | 인도 목록 확인 |",
  "",
  "- 기간은 선금 입금일(착수일)부터 센다.",
  "- \"갑\"의 확인이나 자료 제공이 늦어지면 그만큼 다음 단계가 뒤로 밀린다.",
].join("\n");

export const CHECKLIST_TEMPLATE = [
  "요구사항 정의서의 기능 목록을 기준으로 확인한다. 결함 등급은 치명(서비스 이용 불가), 주요(핵심 기능 오류), 경미(화면·문구)로 나눈다.",
  "| 번호 | 확인 항목 | 기준 | 결과 | 결함 등급·비고 |",
  "| --- | --- | --- | --- | --- |",
  "| 1 | 회원가입·로그인 | 요구사항 정의서 1~2번 | 적합 / 부적합 |  |",
  "| 2 | 메인 화면 | 요구사항 정의서 3번 | 적합 / 부적합 |  |",
  "| 3 | 관리자 회원 관리 | 요구사항 정의서 4번 | 적합 / 부적합 |  |",
  "| 4 | 모바일 화면 | 주요 화면이 깨지지 않음 | 적합 / 부적합 |  |",
  "",
  "## 검수 결과",
  "| 결과 | 확인일 | 확인자 |",
  "| --- | --- | --- |",
  "| 합격 / 조건부 합격(경미 결함은 하자보수) / 불합격 |  |  |",
].join("\n");

export const HANDOVER_TEMPLATE = [
  "| 구분 | 항목 | 전달 방법 | 인도일 | 확인 |",
  "| --- | --- | --- | --- | --- |",
  "| 소스코드 | 저장소 | \"갑\" 계정으로 저장소 이전 |  |  |",
  "| 서버 | 호스팅·클라우드 계정 | 소유자 권한 이전 |  |  |",
  "| 도메인 | 도메인 등록 계정 | 소유자 확인 |  |  |",
  "| 외부 서비스 | 결제·문자·메일·지도 등 | 계정 목록과 키 전달 |  |  |",
  "| 관리자 | 관리자 페이지 계정 | 첫 비밀번호 전달 후 변경 |  |  |",
  "| 앱 마켓 | 구글 플레이·앱 스토어 | \"갑\" 명의 개발자 계정 |  |  |",
  "| 문서 | 운영 안내서, 배포 방법 | 파일 전달 |  |  |",
  "| 디자인 | 디자인 원본 | 파일 또는 공유 링크 |  |  |",
  "",
  "- 비밀번호와 비밀 키는 이 문서에 적지 않고, 안전한 방법으로 따로 전달한다.",
  "- 인도가 끝나면 \"갑\"은 모든 계정의 비밀번호를 바꾸고, \"을\"은 보관하던 접근 정보를 삭제한다.",
].join("\n");

export type AnnexPreset = "quote" | "scope" | "requirements" | "schedule" | "checklist" | "handover" | "blank";

export const ANNEX_PRESET_LABELS: Record<AnnexPreset, string> = {
  quote: "견적서 첨부",
  scope: "과업 범위서",
  requirements: "요구사항 정의서",
  schedule: "일정표",
  checklist: "검수 체크리스트",
  handover: "계정·자료 인도 목록",
  blank: "빈 페이지",
};

/** Text presets: annex title + starting body (light markdown, already canonical). */
export const ANNEX_TEXT_PRESETS: Record<Exclude<AnnexPreset, "quote" | "blank">, { title: string; body: string }> = {
  scope: { title: "과업 범위서", body: SCOPE_TEMPLATE },
  requirements: { title: "요구사항 정의서", body: REQUIREMENTS_TEMPLATE },
  schedule: { title: "일정표", body: SCHEDULE_TEMPLATE },
  checklist: { title: "검수 체크리스트", body: CHECKLIST_TEMPLATE },
  handover: { title: "계정·자료 인도 목록", body: HANDOVER_TEMPLATE },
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
