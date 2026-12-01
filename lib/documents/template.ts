import { formatWon, koreanAmount, longDate } from "./format";
import { serializeRich, type ListBlock, type ListItem, type RichBlock } from "./rich";

/**
 * 계약서 템플릿 (light markdown, see lib/documents/rich.ts). Four kinds a Korean dev studio
 * usually sends, written from scratch in the structure of the SW 개발 용역 standard contracts
 * (정의 → 범위 → 기간·대금 → 수행 → 검수 → 권리 → 보증·보안 → 해지 → 분쟁):
 *   sw           소프트웨어 개발 용역 계약서 (default, detailed)
 *   web          웹사이트·앱 제작 계약서 (short, small projects)
 *   maintenance  유지보수·운영 계약서 (monthly fee, response grades, free vs paid work, renewal)
 *   change       기능 추가(변경) 계약서 = 원계약의 부속 합의서
 *
 * Articles are built as a keyed array and numbered at the end; in-text references are written
 * as {{key}} and resolved to "제N조", so adding or dropping an article never breaks them
 * (an unknown key throws). Output goes through serializeRich, so it is already canonical
 * (normalizeRich(text) === text) and every value from the form is escaped by the serializer.
 * It is a starting template, not legal advice: the editor says so (CONTRACT_TEMPLATE_NOTE).
 */

export type ContractTemplateKey = "sw" | "web" | "maintenance" | "change";
export const DEFAULT_TEMPLATE: ContractTemplateKey = "sw";

export type ContractTemplateInput = {
  providerName: string;
  clientName: string;
  title: string;
  total: number;
  depositPercent: number;
  warrantyMonths: number;
  court: string;
  termStart: string | null;
  termEnd: string | null;
  /** 0011 입금 계좌 (bankAccountText): named in the payment article when set. */
  bankAccount?: string;
  /** sw / web: 디자인 시안 수정 횟수 (default 2). */
  designRounds?: number;
  /** maintenance: 월 유지보수료 (VAT 포함). 0 = the contract total. */
  monthlyFee?: number;
  /** maintenance: 매월 유지보수료에 포함되는 단순 요청 작업 시간 (default 8). */
  includedHours?: number;
  /** change: 원계약 이름·번호, 체결일. */
  originalContract?: string;
  originalDate?: string | null;
};

export type TemplateField = "designRounds" | "monthlyFee" | "includedHours" | "originalContract" | "originalDate";

export const CONTRACT_TEMPLATES: Record<
  ContractTemplateKey,
  { label: string; summary: string; fields: TemplateField[]; usesDeposit: boolean; usesWarranty: boolean }
> = {
  sw: {
    label: "소프트웨어 개발 용역 계약서",
    summary: "단계별 산출물·확인, 요구사항 확정·변경, 결함 등급 검수, 인도·이관까지 자세히 정한 기본형",
    fields: ["designRounds"],
    usesDeposit: true,
    usesWarranty: true,
  },
  web: {
    label: "웹사이트·앱 제작 계약서",
    summary: "작은 프로젝트용 간단형. 범위·일정·대금·디자인 수정·검수·인도·하자보수만",
    fields: ["designRounds"],
    usesDeposit: true,
    usesWarranty: true,
  },
  maintenance: {
    label: "유지보수·운영 계약서",
    summary: "월 유지보수료, 요청 등급별 응답 시간, 무상·유상 작업 구분, 자동 갱신",
    fields: ["monthlyFee", "includedHours"],
    usesDeposit: false,
    usesWarranty: false,
  },
  change: {
    label: "기능 추가(변경) 계약서",
    summary: "앞선 계약(원계약)에 붙는 부속 합의서. 추가 범위·금액·일정만 정하고 나머지는 원계약대로",
    fields: ["originalContract", "originalDate"],
    usesDeposit: true,
    usesWarranty: true,
  },
};

export const TEMPLATE_KEYS = Object.keys(CONTRACT_TEMPLATES) as ContractTemplateKey[];

/**
 * Printed title + the sentence above the 개요 table. Contracts without options.template
 * (made before the template library) are "sw", so their paper reads exactly as before.
 */
const PAPER_TEXT: Record<ContractTemplateKey, { title: string; lead: string }> = {
  sw: { title: "외주 개발 계약서", lead: "아래 프로젝트의 개발 업무에 관하여" },
  web: { title: "웹사이트·앱 제작 계약서", lead: "아래 프로젝트의 제작 업무에 관하여" },
  maintenance: { title: "유지보수·운영 계약서", lead: "아래 서비스의 유지보수와 운영 지원에 관하여" },
  change: { title: "기능 추가(변경) 계약서", lead: "원계약에 더하여 아래 추가 업무에 관하여" },
};

export function contractPaperText(template: unknown) {
  return PAPER_TEXT[templateKeyOf(template)];
}

export function templateKeyOf(value: unknown): ContractTemplateKey {
  return TEMPLATE_KEYS.includes(value as ContractTemplateKey) ? (value as ContractTemplateKey) : DEFAULT_TEMPLATE;
}

export const CONTRACT_TEMPLATE_NOTE =
  "기본 템플릿이에요. 프로젝트마다 범위·금액·기간을 확인하고, 금액이 크거나 조건이 특수하면 법률 전문가 검토를 받아 주세요.";

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

/** A list item, optionally with 가./나./다. sub-items. Falsy entries are skipped. */
type Item = string | { t: string; sub: (string | false | null)[]; bullets?: boolean } | false | null | undefined;
type Part = string | { ol: Item[] } | { ul: string[] } | { table: string[][] };
type Clause = { key: string; title: string; body: Part[] };

const ol = (...items: Item[]): Part => ({ ol: items });
const table = (...rows: string[][]): Part => ({ table: rows });

export type BuiltContract = {
  body: string;
  articles: { n: number; key: string; title: string }[];
  /** Every {{key}} reference: the article it was written in and the key it points to. */
  refs: { from: number; to: string }[];
};

function build(clauses: (Clause | false | null)[]): BuiltContract {
  const list = clauses.filter((c): c is Clause => Boolean(c));
  const numbers = new Map(list.map((c, i) => [c.key, i + 1]));
  const refs: BuiltContract["refs"] = [];
  const blocks: RichBlock[] = [];
  list.forEach((clause, i) => {
    const resolve = (s: string) =>
      s.replace(/\{\{(\w+)\}\}/g, (_m, key: string) => {
        const n = numbers.get(key);
        if (!n) throw new Error(`template: unknown article reference {{${key}}} in ${clause.key}`);
        refs.push({ from: i + 1, to: key });
        return `제${n}조`;
      });
    const text = (s: string) => [{ text: resolve(s) }];
    blocks.push({ type: "heading", inline: text(`제${i + 1}조 (${clause.title})`) });
    // 항 numbers run through the whole article (a table between two lists doesn't restart them).
    let no = 1;
    for (const part of clause.body) {
      if (typeof part === "string") blocks.push({ type: "p", inline: text(part) });
      else if ("table" in part) blocks.push({ type: "table", header: true, rows: part.table.map((r) => r.map(text)) });
      else if ("ul" in part) blocks.push({ type: "ul", items: part.ul.map((s) => ({ inline: text(s) })) });
      else {
        const items: ListItem[] = [];
        for (const it of part.ol) {
          if (!it) continue;
          if (typeof it === "string") {
            items.push({ inline: text(it) });
            continue;
          }
          const sub = it.sub.filter((s): s is string => Boolean(s)).map((s) => ({ inline: text(s) }));
          const child: ListBlock = it.bullets ? { type: "ul", items: sub } : { type: "ol", start: 1, items: sub };
          items.push({ inline: text(it.t), ...(sub.length ? { children: [child] } : {}) });
        }
        blocks.push({ type: "ol", start: no, items });
        no += items.length;
      }
    }
  });
  return { body: serializeRich(blocks), articles: list.map((c, i) => ({ n: i + 1, key: c.key, title: c.title })), refs };
}

type Ctx = {
  client: string;
  provider: string;
  project: string;
  term: string;
  deposit: number;
  total: number;
  court: string;
  warranty: number;
  rounds: number;
  bank: string;
  input: ContractTemplateInput;
};

function ctxOf(input: ContractTemplateInput, fallbackTerm: string): Ctx {
  const clean = (s: string | undefined) => (s ?? "").replace(/[\r\n\t]+/g, " ").trim();
  return {
    client: clean(input.clientName) || "발주자",
    provider: clean(input.providerName) || "플럭(PLUCK)",
    project: clean(input.title) || "소프트웨어 개발",
    term:
      input.termStart && input.termEnd
        ? `${longDate(input.termStart)}부터 ${longDate(input.termEnd)}까지로 한다`
        : fallbackTerm,
    deposit: clampPercent(input.depositPercent),
    total: Math.max(0, Math.round(Number(input.total) || 0)),
    court: clean(input.court) || "서울중앙지방법원",
    warranty: Math.max(0, Math.round(Number(input.warrantyMonths) || 0)),
    rounds: input.designRounds === undefined || input.designRounds === null ? 2 : Math.max(0, Math.round(Number(input.designRounds) || 0)),
    bank: clean(input.bankAccount),
    input,
  };
}

const DEV_TERM = "계약 체결일부터 양 당사자가 별도로 합의한 일정(별첨 일정표 또는 견적서)에 따른 납품일까지로 한다";

/** 대금 조항 items: 선금 100 / N / 0 branches (오너 규칙: 공급가 500만원 미만은 100%). */
function paymentItems(c: Ctx, acceptanceRef: string, word = "계약 금액"): Item[] {
  const { deposit, total } = c;
  const depositAmount = Math.round((total * deposit) / 100);
  const balanceAmount = total - depositAmount;
  const account = `대금은 ${c.bank ? `"을"의 계좌(${c.bank})로` : `"을"이 지정한 계좌로`} 지급하며, "을"은 대금을 받을 때 세금계산서(또는 현금영수증)를 발행한다.`;
  const items: Item[] = [`${word}은 ${koreanAmount(total)}(${formatWon(total)}, 부가가치세 포함)으로 한다.`];
  if (deposit >= 100) {
    items.push(`"갑"은 ${word} 전액(100%)인 ${formatWon(total)}을 선금으로 계약 체결일로부터 7일 이내에 지급한다.`);
  } else if (deposit > 0) {
    items.push(`선금: ${word}의 ${deposit}%인 ${formatWon(depositAmount)}을 계약 체결일로부터 7일 이내에 지급한다.`);
    items.push(`잔금: ${word}의 ${100 - deposit}%인 ${formatWon(balanceAmount)}을 ${acceptanceRef}의 검수 완료일로부터 7일 이내에 지급한다.`);
  } else {
    items.push(`대금은 ${acceptanceRef}의 검수 완료일로부터 7일 이내에 일시불로 지급한다.`);
  }
  items.push(account);
  if (deposit > 0) items.push(`"을"의 업무는 선금이 입금된 날부터 시작하며, 선금 입금이 늦어지면 그 기간만큼 일정이 연장된다.`);
  items.push(
    `"갑"이 지급 기일을 지나도록 대금을 지급하지 않으면 "을"은 서면으로 알린 뒤 지급될 때까지 업무와 결과물 인도를 멈출 수 있고, 그 기간만큼 일정이 연장된다. 지급이 늦어진 금액에는 연 6%의 지연이자를 더한다.`,
  );
  return items;
}

function settleSentence(c: Ctx, what = "업무") {
  return c.deposit >= 100
    ? `계약이 중도에 해지되면 양 당사자는 해지 시점까지 "을"이 수행한 ${what}에 해당하는 대금을 기준으로 이미 지급된 대금을 정산하고, "을"은 그때까지의 결과물을 "갑"에게 인도한다.`
    : `계약이 중도에 해지되면 "갑"은 해지 시점까지 "을"이 수행한 ${what}에 해당하는 대금을 정산하여 지급하고, "을"은 그때까지의 결과물을 "갑"에게 인도한다. 이미 지급된 대금이 수행분보다 많으면 "을"은 그 차액을 돌려준다.`;
}

const DEFECT_GRADES = [
  "치명: 서비스를 쓸 수 없거나 데이터가 손상·유출되는 결함 (예: 접속 불가, 결제 오류, 회원가입·로그인 불가)",
  "주요: 핵심 기능이 요구사항과 다르게 동작하지만 다른 방법으로 이용할 수는 있는 결함",
  "경미: 화면 어긋남, 오탈자처럼 서비스 이용에 큰 지장이 없는 결함",
];

const confidentiality = (): Clause => ({
  key: "confidential",
  title: "비밀유지",
  body: [
    ol(
      "양 당사자는 이 계약을 이행하면서 알게 된 상대방의 영업상·기술상 정보를 상대방의 동의 없이 제3자에게 누설하거나 계약 목적 외로 사용하지 않는다.",
      "이미 공개된 정보, 상대방에게서 받기 전부터 적법하게 알고 있던 정보, 법령이나 법원·관공서의 요구로 공개해야 하는 정보는 제1항에서 제외한다.",
      "계약이 끝나면 각 당사자는 상대방의 요청에 따라 받은 자료를 돌려주거나 파기한다. 이 조의 의무는 계약이 끝난 뒤에도 2년간 유지된다.",
    ),
  ],
});

const privacy = (scope: string): Clause => ({
  key: "privacy",
  title: "개인정보 처리 위탁",
  body: [
    ol(
      `"을"이 업무를 수행하면서 "갑"이 보유한 개인정보를 처리하게 되는 경우, 이 조는 「개인정보 보호법」 제26조에 따른 업무 위탁 계약으로 본다.`,
      `위탁 업무는 ${scope}에 필요한 범위로 한정하며, "을"은 그 목적 외로 개인정보를 이용하거나 제3자에게 제공하지 않는다.`,
      `"을"은 개인정보에 접근하는 인원을 최소한으로 하고, 접근 권한 관리, 암호화, 접속 기록 보관 등 관련 법령이 정한 안전조치를 한다. 개발과 테스트에는 가능하면 시험용(가상) 데이터를 쓴다.`,
      `"을"은 "갑"의 서면 동의 없이 개인정보 처리를 다시 위탁하지 않는다.`,
      `"갑"은 위탁 업무의 처리 현황을 점검할 수 있으며, 개인정보의 유출 등 사고가 생기면 "을"은 지체 없이 "갑"에게 알리고 피해를 줄이기 위한 조치를 한다.`,
      `계약이 끝나거나 처리 목적을 달성하면 "을"은 보유한 개인정보를 지체 없이 파기하거나 "갑"에게 돌려주고, 그 결과를 알린다.`,
    ),
  ],
});

const forceMajeure = (): Clause => ({
  key: "force",
  title: "불가항력",
  body: [
    ol(
      "천재지변, 전쟁, 감염병의 확산, 정부의 조치, 통신·클라우드 서비스의 대규모 장애 등 양 당사자가 통제할 수 없는 사유로 계약을 이행하지 못한 경우 그 책임을 지지 않는다.",
      "그런 사유가 생긴 당사자는 지체 없이 상대방에게 알리고, 양 당사자는 일정 조정 등 대응 방안을 협의한다.",
    ),
  ],
});

const notice = (): Clause => ({
  key: "notice",
  title: "통지",
  body: [
    ol(
      "이 계약에 관한 통지는 계약서에 적힌 연락처(전자우편 포함) 또는 양 당사자가 정한 소통 창구로 한다.",
      "연락처가 바뀌면 지체 없이 상대방에게 알리며, 알리지 않아 생긴 불이익은 알리지 않은 당사자가 진다.",
    ),
  ],
});

const dispute = (c: Ctx): Clause => ({
  key: "dispute",
  title: "분쟁 해결",
  body: [
    `이 계약과 관련하여 분쟁이 생기면 양 당사자는 먼저 협의로 해결하고, 협의가 되지 않으면 ${c.court}을 제1심 관할 법원으로 한다.`,
  ],
});

const misc = (): Clause => ({
  key: "misc",
  title: "기타",
  body: [
    ol(
      "이 계약에서 정하지 않은 사항은 양 당사자가 협의하여 정하고, 협의가 되지 않으면 관련 법령과 일반 상관례에 따른다.",
      "이 계약의 변경은 양 당사자의 서면 합의로만 할 수 있다.",
      "이 계약의 일부 조항이 무효가 되더라도 나머지 조항의 효력에는 영향이 없다.",
      "이 계약은 전자 문서로 작성하며, 양 당사자의 전자서명으로 체결된 것으로 본다. 각 당사자는 서명된 문서(PDF)를 보관한다.",
    ),
  ],
});

const subcontract = (): Clause => ({
  key: "subcontract",
  title: "재위탁",
  body: [
    `"을"은 "갑"의 서면 동의 없이 업무의 전부 또는 주요 부분을 제3자에게 다시 맡기지 않는다. 동의를 받아 일부를 맡긴 경우에도 그 업무에 대한 책임은 "을"이 진다.`,
  ],
});

const assignment = (): Clause => ({
  key: "assignment",
  title: "권리·의무의 양도 금지",
  body: [`양 당사자는 상대방의 서면 동의 없이 이 계약상의 권리와 의무를 제3자에게 양도하거나 담보로 제공하지 않는다.`],
});

function rightsWarranty(): Clause {
  return {
    key: "guarantee",
    title: "권리 보증",
    body: [
      `"을"은 자신이 만든 결과물이 제3자의 지식재산권을 침해하지 않음을 보증한다. 제3자가 권리 침해를 주장하면 "을"은 자기 책임과 비용으로 이를 해결한다. 다만 "갑"이 제공한 자료나 "갑"의 구체적인 지시로 생긴 문제는 그러하지 아니하다.`,
    ],
  };
}

function designClause(c: Ctx, changeRef: string): Clause {
  return {
    key: "design",
    title: "디자인 시안과 수정",
    body: [
      ol(
        `"을"은 기획 단계에서 확인된 화면 구성을 바탕으로 주요 화면의 디자인 시안을 제시한다.`,
        c.rounds > 0
          ? `디자인 수정은 시안 제시 후 ${c.rounds}회까지 계약 금액에 포함된다. 한 번의 수정이란 "갑"이 의견을 한 번에 모아 전달하고 "을"이 이를 반영하는 것을 말한다.`
          : `디자인 수정 횟수는 따로 정하지 않으며, 수정마다 작업량과 비용을 양 당사자가 협의한다.`,
        c.rounds > 0 &&
          `제2항의 횟수를 넘는 수정이나, 확정된 디자인의 방향(콘셉트, 전체 배치)을 바꾸는 수정은 ${changeRef}에 따라 추가 비용과 일정을 협의한다.`,
        `"갑"이 마지막 수정본을 확인하거나, 수정 의견 없이 5영업일이 지나면 디자인이 확정된 것으로 본다.`,
        `디자인에 쓰는 글꼴, 이미지, 아이콘은 상업적으로 쓸 수 있는 것을 사용하며, 유료 소재가 필요하면 "을"은 미리 알리고 그 비용은 "갑"이 부담한다.`,
      ),
    ],
  };
}

function clampPercent(value: number) {
  const n = Math.round(Number(value) || 0);
  return Math.min(100, Math.max(0, n));
}

// ---------------------------------------------------------------------------
// (a) 소프트웨어 개발 용역 계약서
// ---------------------------------------------------------------------------

function swContract(input: ContractTemplateInput): BuiltContract {
  const c = ctxOf(input, DEV_TERM);
  return build([
    {
      key: "purpose",
      title: "목적",
      body: [
        `이 계약은 ${c.client}(이하 "갑")이 ${c.provider}(이하 "을")에게 의뢰한 "${c.project}"(이하 "본 프로젝트") 소프트웨어 개발 용역에 관하여 "갑"과 "을"의 권리와 의무, 그 밖에 필요한 사항을 정하는 것을 목적으로 한다.`,
      ],
    },
    {
      key: "definitions",
      title: "용어의 정의",
      body: [
        "이 계약에서 쓰는 용어의 뜻은 다음과 같다.",
        ol(
          `"결과물"이란 "을"이 본 프로젝트를 수행하여 만든 프로그램, 소스코드, 화면 디자인, 데이터베이스 구조와 이에 딸린 문서를 말한다.`,
          `"요구사항 정의서"란 본 프로젝트에서 구현할 기능과 화면을 목록으로 정리하여 양 당사자가 확인한 문서(기능 목록 포함)를 말한다.`,
          `"납품"이란 "을"이 결과물을 "갑"이 확인할 수 있는 상태(배포된 서비스, 테스트 서버, 저장소 또는 파일)로 제공하는 것을 말한다.`,
          `"검수"란 "갑"이 납품된 결과물이 요구사항 정의서에 맞게 동작하는지 확인하는 것을 말한다.`,
          `"결함"이란 결과물이 요구사항 정의서와 다르게 동작하거나 오류가 생기는 것을 말하며, 새로운 기능의 요청이나 디자인 취향의 변경은 결함이 아니다.`,
          `"서면"이란 종이 문서뿐 아니라 전자우편, 메신저, 협업 도구 등 내용과 발신자를 확인할 수 있는 전자 문서를 포함한다.`,
        ),
      ],
    },
    {
      key: "documents",
      title: "계약 문서와 우선순위",
      body: [
        ol(
          "이 계약은 계약서 본문, 별첨 문서(견적서, 과업 범위서, 요구사항 정의서, 일정표 등), 양 당사자가 서면으로 합의한 변경 사항으로 이루어진다.",
          "각 문서의 내용이 서로 다르면 계약서 본문, 별첨 문서, 그 밖의 서면 합의 순서로 우선한다. 다만 계약 체결 뒤 양 당사자가 서면으로 변경에 합의한 사항은 그 변경 범위에서 가장 우선한다.",
        ),
      ],
    },
    {
      key: "scope",
      title: "업무 범위",
      body: [
        ol(
          `"을"이 수행할 업무의 범위는 별첨 견적서(품목)와 {{requirements}}에 따라 확정한 요구사항 정의서로 한다.`,
          {
            t: "다음 사항은 별첨 문서에 따로 적혀 있지 않으면 업무 범위에 포함되지 않는다.",
            sub: [
              "서버·도메인·유료 외부 서비스(결제대행, 문자·메일 발송, 지도, AI API 등)의 이용료와 앱 마켓 개발자 등록비",
              "문구·사진·영상·번역 등 콘텐츠의 제작과 입력",
              "기존 시스템의 데이터 이관",
              "검수 완료 후의 운영과 유지보수({{maintenance}})",
            ],
          },
          "업무 범위에 없는 작업은 {{requirements}}의 변경 절차에 따라 추가할 수 있다.",
        ),
      ],
    },
    {
      key: "term",
      title: "계약 기간",
      body: [
        ol(
          `계약 기간은 ${c.term}.`,
          "세부 일정은 {{phases}}의 단계에 따르며, 별첨 일정표가 있으면 그 일정표에 따른다.",
          `"갑"의 자료 제공 지연, 요구사항 변경, 확인·회신 지연, 외부 서비스의 심사 지연 등 "을"에게 책임이 없는 사유로 일정이 늦어지면 그 기간만큼 계약 기간이 연장된 것으로 본다.`,
        ),
      ],
    },
    { key: "payment", title: "계약 금액과 지급 방법", body: [ol(...paymentItems(c, "{{acceptance}}"))] },
    {
      key: "team",
      title: "수행 체계와 소통",
      body: [
        ol(
          "양 당사자는 계약 체결 후 지체 없이 본 프로젝트의 담당자를 정하여 상대방에게 알린다. 담당자의 서면 확인은 각 당사자의 확인으로 본다.",
          `"을"은 진행 상황을 주 1회 이상 "갑"에게 공유하고, 일정에 영향을 주는 문제가 생기면 지체 없이 알린다.`,
          "업무 요청과 확인은 양 당사자가 정한 소통 창구(메신저, 협업 도구, 전자우편 등)로 하며, 구두로 정한 중요한 사항은 서면으로 다시 확인한다.",
        ),
      ],
    },
    {
      key: "phases",
      title: "개발 단계와 산출물",
      body: [
        "본 프로젝트는 다음 단계로 진행한다. 단계별 기간은 별첨 일정표(없으면 양 당사자가 합의한 일정)에 따른다.",
        table(
          ["단계", "주요 업무", "산출물", "확인 방법"],
          ["기획", "요구사항 정리, 화면 구성", "요구사항 정의서(기능 목록), 화면 설계서", `"갑"의 서면 확인`],
          ["디자인", "주요 화면 디자인", "디자인 시안", "{{design}}에 따른 확정"],
          ["개발", "화면·기능·관리자 구현", "테스트 서버의 동작 화면", "진행 공유와 중간 시연"],
          ["테스트", "기능 시험, 결함 수정", "테스트 결과, 검수 체크리스트", "{{acceptance}}에 따른 검수"],
          ["오픈", "운영 환경 배포, 운영 이관", "운영 서비스, 소스코드, 운영 안내서", "{{launch}}·{{delivery}}에 따른 인도"],
        ),
        ol(
          `"을"은 각 단계의 산출물을 "갑"에게 제출하고, "갑"은 제출받은 날부터 5영업일 이내에 확인 결과(수정 의견 포함)를 서면으로 알린다.`,
          `"갑"이 제1항의 기간 안에 의견을 주지 않으면 그 단계의 산출물은 확인된 것으로 보고, "을"은 다음 단계를 진행할 수 있다.`,
          "확인된 단계의 산출물을 다시 바꾸는 것은 {{requirements}}의 변경으로 처리한다.",
        ),
      ],
    },
    {
      key: "requirements",
      title: "요구사항 확정과 변경",
      body: [
        ol(
          `요구사항은 기획 단계의 산출물(요구사항 정의서)을 "갑"이 확인한 때에 확정된다. 확정 전에는 계약 금액과 일정 안에서 조정할 수 있다.`,
          {
            t: "요구사항이 확정된 뒤의 기능 추가나 변경은 다음 절차에 따른다.",
            sub: [
              `"갑"이 변경 내용을 서면으로 요청한다.`,
              `"을"은 요청을 받은 날부터 5영업일 이내에 작업량, 추가 비용, 일정 변경을 검토하여 알린다.`,
              "양 당사자가 서면(변경 합의서 또는 메신저 확인)으로 합의한 뒤에 반영한다.",
            ],
          },
          `문구, 색상, 간단한 배치 조정처럼 작업량이 적은 수정은 추가 비용 없이 반영한다. 다만 그런 수정이 쌓여 일정에 영향을 주면 "을"은 "갑"과 일정을 다시 협의할 수 있다.`,
          "변경 합의를 기다리는 동안 그 변경과 관련된 작업은 멈출 수 있으며, 그 기간은 지체 일수에 넣지 않는다.",
        ),
      ],
    },
    designClause(c, "{{requirements}}"),
    {
      key: "cooperation",
      title: `"갑"의 협조와 자료 제공`,
      body: [
        ol(
          `"갑"은 본 프로젝트에 필요한 자료(문구, 이미지, 로고, 계정, 외부 서비스 정보 등)를 "을"이 요청한 때에 제공하고, 확인과 의사결정에 성실히 협조한다.`,
          `"갑"이 제공한 자료(문구, 이미지, 로고, 데이터 등)의 저작권·초상권 등 권리 문제는 "갑"이 책임진다.`,
          `결과물 확인에 필요한 테스트 계정, 기기, 외부 서비스의 테스트 환경은 "갑"이 협조하여 마련한다.`,
        ),
      ],
    },
    {
      key: "acceptance",
      title: "테스트와 검수",
      body: [
        ol(
          `"을"은 납품 전에 요구사항 정의서의 기능 목록을 기준으로 자체 테스트를 하고, 그 결과와 검수 체크리스트를 "갑"에게 제공한다.`,
          {
            t: `"갑"은 납품일부터 7일 이내에 기능 목록을 기준으로 검수하고 그 결과를 서면으로 알린다. 발견된 결함은 다음 등급으로 나누어 알린다.`,
            sub: DEFECT_GRADES,
          },
          `"을"은 치명·주요 결함을 보완하여 다시 납품하고, "갑"은 다시 납품된 날부터 5영업일 이내에 그 부분을 재검수한다.`,
          "치명·주요 결함이 없으면 검수에 합격한 것으로 본다. 경미한 결함은 검수 완료를 막지 않으며 {{warranty}}의 하자보수로 처리한다.",
          `제2항 또는 제3항의 기간 안에 "갑"이 의견을 주지 않거나, "갑"이 결과물을 실제 서비스에 사용하기 시작한 때에는 검수가 완료된 것으로 본다.`,
          "요구사항 정의서에 없는 기능이나 디자인 취향의 차이는 검수 불합격 사유가 아니며, {{requirements}}의 변경으로 처리한다.",
        ),
      ],
    },
    {
      key: "launch",
      title: "오픈과 배포 지원",
      body: [
        ol(
          `"을"은 검수 완료 후 "갑"과 정한 날에 결과물을 운영 환경에 배포하고, 도메인 연결과 기본 설정을 지원한다.`,
          `앱을 만드는 경우 "을"은 앱 마켓(구글 플레이, 앱 스토어) 등록 자료를 준비하고 심사 대응을 지원한다. 개발자 계정은 "갑"의 명의로 만들며, 마켓의 심사 결과와 심사 기간은 "을"의 책임이 아니다.`,
          `오픈일부터 14일 동안을 안정화 기간으로 하여, "을"은 운영 중 발견된 결함을 우선하여 수정한다.`,
        ),
      ],
    },
    {
      key: "training",
      title: "운영 이관과 관리자 교육",
      body: [
        ol(
          `"을"은 오픈 전후에 "갑"의 담당자에게 관리자 기능 사용법을 1회(2시간 이내, 원격 또는 대면) 교육한다. 추가 교육은 협의하여 정한다.`,
          `"을"은 관리자 사용 안내서와 운영에 필요한 기본 정보(서버 구성, 배포 방법, 외부 서비스 목록)를 문서로 제공한다.`,
        ),
      ],
    },
    {
      key: "delivery",
      title: "소스코드와 계정 인도",
      body: [
        ol(
          {
            t: `"을"은 {{ip}}에 따라 권리가 이전되는 때에 다음 자료를 "갑"에게 인도한다.`,
            sub: [
              `결과물의 소스코드 전체 ("갑" 명의 저장소로 이전하거나 압축 파일로 전달)`,
              "빌드·배포 방법과 환경 설정 안내 (비밀 키와 비밀번호는 안전한 방법으로 따로 전달)",
              "서버, 도메인, 외부 서비스, 관리자 계정의 목록과 접근 권한",
              "디자인 원본 파일 (견적서에 디자인이 포함된 경우)",
            ],
          },
          `인도할 자료의 목록은 별첨 계정·자료 인도 목록이 있으면 그에 따르며, "갑"은 인도받은 날부터 7일 이내에 빠진 것이 없는지 확인한다.`,
          `"을"이 대신 만든 계정은 인도와 함께 비밀번호를 바꾸도록 안내하고, "을"은 인도 후 보관하던 접근 정보를 삭제한다.`,
        ),
      ],
    },
    {
      key: "costs",
      title: "서버와 외부 서비스 비용",
      body: [
        ol(
          `서버, 도메인, 유료 외부 서비스, 앱 마켓 등록비 등 결과물 운영에 드는 비용은 별첨 견적서에 따로 정하지 않으면 "갑"이 부담한다.`,
          `외부 서비스 계정은 원칙적으로 "갑"의 명의로 만든다. 개발 편의를 위해 "을"이 먼저 개설하거나 비용을 대신 낸 경우 "갑"은 실비를 정산하고, "을"은 검수 완료 시 계정과 권한을 "갑"에게 넘긴다.`,
          `외부 서비스의 요금 변경, 정책 변경, 서비스 중단은 "을"의 책임이 아니며, 그에 따른 수정은 별도로 협의한다.`,
        ),
      ],
    },
    {
      key: "delay",
      title: "지체상금",
      body: [
        ol(
          `"을"에게 책임 있는 사유로 납품이 계약 기간보다 늦어지면 "을"은 늦어진 하루마다 계약 금액의 1,000분의 1을 지체상금으로 "갑"에게 지급한다. 다만 지체상금의 합계는 계약 금액의 10%를 넘지 않는다.`,
          `{{term}} 제3항의 사유, {{force}}의 불가항력, 요구사항 변경 협의와 "갑"의 확인을 기다린 기간은 지체 일수에 넣지 않는다.`,
        ),
      ],
    },
    {
      key: "ip",
      title: "지식재산권",
      body: [
        ol(
          `결과물과 소스코드에 대한 저작재산권은 "갑"이 계약 금액을 모두 지급한 때에 "갑"에게 이전된다. 그 전까지 "갑"은 검수와 시험 목적으로만 결과물을 사용할 수 있다.`,
          `"을"이 본 프로젝트 이전부터 보유하던 기술, 범용 모듈·라이브러리, 오픈소스는 제1항에서 제외하며, "갑"은 결과물을 이용하는 데 필요한 범위에서 이를 기간 제한 없이 무상으로 사용할 수 있다.`,
          `결과물에 포함된 오픈소스는 각 라이선스 조건을 따르며, "을"은 "갑"이 요청하면 사용한 주요 오픈소스 목록을 제공한다.`,
          `"을"은 본 프로젝트에서 얻은 일반적인 기술과 노하우를 다른 업무에 사용할 수 있다. 다만 "갑"의 비밀정보와 "갑"만을 위해 만든 고유한 기능은 그러하지 아니하다.`,
        ),
      ],
    },
    {
      key: "portfolio",
      title: "저작인격권과 포트폴리오",
      body: [
        ol(
          `"을"은 "갑"이 결과물을 수정·변형·확장하여 사용하는 것에 대하여 저작인격권(공표권, 성명표시권, 동일성유지권)을 행사하지 않는다.`,
          `"을"은 결과물을 회사 소개와 포트폴리오(누리집, 제안서 등)에 프로젝트 이름, 화면, 주요 기능 정도로 소개할 수 있다. 이 경우 "갑"의 비밀정보와 개인정보는 공개하지 않는다.`,
          `"갑"이 포트폴리오 공개를 원하지 않거나 공개 시점을 늦추기를 원하면 서면으로 알리며, "을"은 이에 따른다.`,
        ),
      ],
    },
    rightsWarranty(),
    confidentiality(),
    privacy("결과물의 개발·테스트·배포·하자보수"),
    {
      key: "warranty",
      title: "하자보수",
      body: [
        c.warranty > 0
          ? ol(
              `"을"은 검수 완료일부터 ${c.warranty}개월 동안 요구사항 정의서 범위 안에서 발생한 결함을 무상으로 수정한다.`,
              `하자 접수는 서면으로 하며, "을"은 접수 후 치명 결함은 1영업일 이내, 그 밖의 결함은 3영업일 이내에 조치 계획을 알리고 수정한다.`,
              {
                t: "다음은 하자보수 대상에서 제외한다.",
                sub: [
                  `"갑" 또는 제3자가 결과물을 임의로 수정하여 생긴 문제`,
                  "외부 서비스의 정책 변경·장애, 운영 환경(서버·브라우저·OS)의 변경으로 생긴 문제",
                  "계약 범위 밖의 사용, 새 기능 추가, 디자인 변경 요청",
                  `"갑"이 제공한 자료나 데이터의 오류로 생긴 문제`,
                ],
              },
              "하자보수 기간이 지난 뒤의 수정은 {{maintenance}}에 따른다.",
            )
          : ol(
              "하자보수 기간은 따로 두지 않으며, 검수 완료 후의 수정은 별도로 협의한다.",
              "검수 완료 후의 수정과 운영은 {{maintenance}}에 따른다.",
            ),
      ],
    },
    {
      key: "maintenance",
      title: "유지보수",
      body: [
        ol(
          "하자보수 기간 이후의 운영, 서버 관리, 기능 개선, 정기 점검 등 유지보수는 이 계약에 포함되지 않으며, 필요하면 양 당사자가 별도의 유지보수 계약을 맺는다.",
          "유지보수 계약이 없는 동안의 수정 요청은 건별로 작업 범위와 비용을 협의하여 진행한다.",
        ),
      ],
    },
    subcontract(),
    assignment(),
    {
      key: "termination",
      title: "계약 해제·해지",
      body: [
        ol(
          "일방이 이 계약을 위반하고 상대방의 서면 시정 요구를 받은 뒤 14일 이내에 시정하지 않으면 상대방은 계약을 해제하거나 해지할 수 있다.",
          "일방에게 파산·회생 절차의 신청, 어음·수표의 부도, 영업의 중단 등으로 계약을 이행하기 어려운 사정이 생기면 상대방은 서면 통지로 즉시 계약을 해지할 수 있다.",
          `"갑"은 사정에 따라 서면 통지로 계약을 해지할 수 있다. 이 경우 "갑"은 {{settlement}}의 정산과 함께 "을"이 해지 때문에 이미 지출한 비용을 부담한다.`,
          `"갑"이 대금 지급이나 자료 제공을 30일 넘게 미루어 업무를 진행할 수 없으면 "을"은 서면 통지 후 계약을 해지할 수 있다.`,
        ),
      ],
    },
    {
      key: "settlement",
      title: "해지 시 정산과 인도",
      body: [
        ol(
          settleSentence(c),
          "수행한 업무의 비율은 {{phases}}의 단계별 진행 상황과 제출된 산출물을 기준으로 양 당사자가 협의하여 정한다.",
          `해지 때 인도한 결과물의 권리는 정산이 끝난 때에 "갑"에게 이전된다.`,
          "일방의 책임 있는 사유로 해지된 경우 상대방은 {{damages}}에 따라 손해배상을 청구할 수 있다.",
        ),
      ],
    },
    {
      key: "damages",
      title: "손해배상",
      body: [
        ol(
          "일방이 고의 또는 과실로 이 계약을 위반하여 상대방에게 손해를 입힌 경우 그 손해를 배상한다.",
          "배상액은 고의 또는 중대한 과실이 아닌 한 계약 금액을 넘지 않으며, 간접손해, 특별한 사정으로 생긴 손해와 영업이익의 상실은 포함하지 않는다.",
          "납품 지연으로 생긴 손해는 {{delay}}의 지체상금으로 배상한 것으로 본다. 다만 고의 또는 중대한 과실이 있으면 그러하지 아니하다.",
        ),
      ],
    },
    forceMajeure(),
    notice(),
    dispute(c),
    misc(),
  ]);
}

// ---------------------------------------------------------------------------
// (b) 웹사이트·앱 제작 계약서 (간단형)
// ---------------------------------------------------------------------------

function webContract(input: ContractTemplateInput): BuiltContract {
  const c = ctxOf(input, DEV_TERM);
  return build([
    {
      key: "purpose",
      title: "목적",
      body: [
        `이 계약은 ${c.client}(이하 "갑")이 ${c.provider}(이하 "을")에게 의뢰한 "${c.project}"(이하 "본 제작")의 제작에 관하여 필요한 사항을 정하는 것을 목적으로 한다.`,
      ],
    },
    {
      key: "scope",
      title: "제작 범위",
      body: [
        ol(
          "제작 범위는 별첨 견적서(품목)와 양 당사자가 확인한 화면·기능 목록으로 한다.",
          {
            t: "다음은 별첨에 따로 적혀 있지 않으면 범위에 포함되지 않는다.",
            sub: [
              "서버·도메인·유료 외부 서비스의 이용료",
              "문구·사진·영상 등 콘텐츠의 제작",
              "오픈 이후의 운영과 유지보수",
            ],
          },
        ),
      ],
    },
    {
      key: "term",
      title: "제작 기간과 진행",
      body: [
        ol(
          `제작 기간은 ${c.term}.`,
          `본 제작은 기획(화면 구성) → 디자인 → 개발 → 검수 → 오픈 순서로 진행하며, "을"은 단계마다 결과를 "갑"에게 보여 주고 확인을 받는다.`,
          `"갑"은 확인 요청을 받은 날부터 5영업일 이내에 의견을 주며, 그 기간 안에 의견이 없으면 그 단계는 확인된 것으로 본다.`,
          `"갑"의 자료 제공·확인 지연 등 "을"에게 책임이 없는 사유로 일정이 늦어지면 그 기간만큼 제작 기간이 연장된다.`,
        ),
      ],
    },
    { key: "payment", title: "제작비와 지급 방법", body: [ol(...paymentItems(c, "{{acceptance}}", "제작비"))] },
    {
      key: "cooperation",
      title: "자료 제공",
      body: [
        ol(
          `"갑"은 제작에 필요한 문구, 이미지, 로고, 계정 정보 등을 "을"이 요청한 때에 제공한다.`,
          `"갑"이 제공한 자료의 저작권·초상권 등 권리 문제는 "갑"이 책임진다.`,
        ),
      ],
    },
    designClause(c, "{{change}}"),
    {
      key: "change",
      title: "범위 변경",
      body: [
        ol(
          `화면이나 기능을 추가하거나 확인된 내용을 바꾸려면 "갑"이 서면으로 요청하고, "을"이 알린 추가 비용과 일정에 양 당사자가 합의한 뒤에 반영한다.`,
          "문구, 색상, 간단한 배치 조정처럼 작업량이 적은 수정은 추가 비용 없이 반영한다.",
        ),
      ],
    },
    {
      key: "acceptance",
      title: "검수",
      body: [
        ol(
          `"갑"은 "을"이 완성본을 보여 준 날부터 7일 이내에 확인된 화면·기능 목록을 기준으로 검수하고 결과를 서면으로 알린다.`,
          `"을"은 서비스 이용에 지장이 있는 결함을 고쳐 다시 보여 주고, "갑"은 5영업일 이내에 그 부분을 다시 확인한다.`,
          `기간 안에 "갑"의 의견이 없거나 "갑"이 결과물을 실제로 쓰기 시작하면 검수가 완료된 것으로 본다. 오탈자 같은 경미한 결함은 {{warranty}}의 하자보수로 처리한다.`,
        ),
      ],
    },
    {
      key: "delivery",
      title: "오픈과 인도",
      body: [
        ol(
          `"을"은 검수 완료 후 결과물을 운영 환경에 배포하고 도메인 연결을 지원한다. 앱은 "갑" 명의의 개발자 계정으로 마켓 심사를 신청하며, 심사 결과는 "을"의 책임이 아니다.`,
          `"을"은 제작비를 모두 받은 때에 소스코드, 관리자 계정, 사용 안내를 "갑"에게 인도하고, 관리자 기능 사용법을 1회 안내한다.`,
        ),
      ],
    },
    {
      key: "costs",
      title: "서버와 외부 서비스 비용",
      body: [
        `서버, 도메인, 유료 외부 서비스, 앱 마켓 등록비는 별첨에 따로 정하지 않으면 "갑"이 부담하며, 계정은 원칙적으로 "갑"의 명의로 만든다. "을"이 대신 낸 비용은 실비로 정산한다.`,
      ],
    },
    {
      key: "ip",
      title: "권리",
      body: [
        ol(
          `결과물의 저작재산권은 "갑"이 제작비를 모두 지급한 때에 "갑"에게 이전된다. 다만 "을"이 이전부터 보유하던 기술, 범용 모듈, 오픈소스는 제외하며 "갑"은 결과물에 필요한 범위에서 이를 무상으로 쓸 수 있다.`,
          `"을"은 "갑"이 결과물을 수정·변형하여 쓰는 것에 대하여 저작인격권을 행사하지 않는다.`,
          `"을"은 결과물을 포트폴리오로 소개할 수 있다. 다만 "갑"이 원하지 않는다고 서면으로 알리면 공개하지 않으며, 어느 경우에도 "갑"의 비밀정보와 개인정보는 공개하지 않는다.`,
        ),
      ],
    },
    {
      key: "confidential",
      title: "비밀유지와 개인정보",
      body: [
        ol(
          "양 당사자는 이 계약을 이행하면서 알게 된 상대방의 정보를 동의 없이 제3자에게 알리거나 계약 목적 외로 쓰지 않으며, 이 의무는 계약이 끝난 뒤에도 2년간 유지된다.",
          `"을"이 "갑"의 개인정보를 처리하게 되면 「개인정보 보호법」을 지키고, 제작 목적 외로 이용하지 않으며, 계약이 끝나면 지체 없이 파기하거나 돌려준다.`,
        ),
      ],
    },
    {
      key: "warranty",
      title: "하자보수",
      body: [
        c.warranty > 0
          ? ol(
              `"을"은 검수 완료일부터 ${c.warranty}개월 동안 제작 범위 안에서 발생한 결함을 무상으로 수정한다.`,
              `"갑" 또는 제3자의 임의 수정, 외부 서비스의 장애나 정책 변경, 새 기능이나 디자인 변경 요청은 하자보수 대상이 아니다.`,
              "하자보수 기간 이후의 수정과 운영은 별도의 유지보수 계약 또는 건별 협의로 정한다.",
            )
          : ol(
              "하자보수 기간은 따로 두지 않으며, 검수 완료 후의 수정은 별도로 협의한다.",
              "오픈 이후의 운영은 별도의 유지보수 계약 또는 건별 협의로 정한다.",
            ),
      ],
    },
    {
      key: "termination",
      title: "계약 해지와 정산",
      body: [
        ol(
          "일방이 계약을 위반하고 서면 시정 요구를 받은 뒤 14일 이내에 시정하지 않으면 상대방은 계약을 해지할 수 있다.",
          `"갑"은 사정에 따라 서면 통지로 계약을 해지할 수 있으며, 이 경우 "을"이 해지 때문에 이미 지출한 비용을 부담한다.`,
          settleSentence(c, "작업"),
        ),
      ],
    },
    {
      key: "damages",
      title: "손해배상",
      body: [
        `일방이 고의 또는 과실로 계약을 위반하여 상대방에게 손해를 입히면 배상한다. 배상액은 고의 또는 중대한 과실이 아닌 한 제작비를 넘지 않으며, 간접손해와 영업이익의 상실은 포함하지 않는다.`,
      ],
    },
    forceMajeure(),
    dispute(c),
    misc(),
  ]);
}

// ---------------------------------------------------------------------------
// (c) 유지보수·운영 계약서
// ---------------------------------------------------------------------------

function maintenanceContract(input: ContractTemplateInput): BuiltContract {
  const c = ctxOf(input, "계약 체결일부터 1년으로 한다");
  const fee = Math.max(0, Math.round(Number(input.monthlyFee) || 0)) || c.total;
  const hours = input.includedHours === undefined || input.includedHours === null ? 8 : Math.max(0, Math.round(Number(input.includedHours) || 0));
  const account = `${c.bank ? `"을"의 계좌(${c.bank})로` : `"을"이 지정한 계좌로`} 지급하며, "을"은 대금을 받을 때 세금계산서(또는 현금영수증)를 발행한다.`;
  return build([
    {
      key: "purpose",
      title: "목적",
      body: [
        `이 계약은 ${c.client}(이하 "갑")이 운영하는 "${c.project}"(이하 "대상 서비스")의 유지보수와 운영 지원을 ${c.provider}(이하 "을")에게 맡기는 데 필요한 사항을 정하는 것을 목적으로 한다.`,
      ],
    },
    {
      key: "scope",
      title: "대상 서비스와 업무 범위",
      body: [
        ol(
          "대상 서비스의 범위(누리집 주소, 앱, 관리자 페이지, 서버 등)는 별첨 문서에 적은 대로 하며, 별첨이 없으면 계약 체결일 현재 운영 중인 대상 서비스 전체로 한다.",
          {
            t: `"을"이 수행하는 업무는 다음과 같다.`,
            sub: [
              "장애 접수와 복구",
              "결함(버그) 수정",
              "서버·도메인·보안 인증서 상태 점검 (월 1회)",
              "보안 업데이트와 사용 중인 라이브러리 점검",
              "백업 상태 확인",
              "문구·이미지 교체, 설정 변경 같은 단순 운영 요청",
            ],
          },
          {
            t: "다음은 업무 범위에 포함되지 않으며, 필요하면 {{billing}}에 따라 따로 정한다.",
            sub: [
              "새 기능 개발, 화면 개편, 구조를 바꾸는 대규모 수정",
              "서버·도메인·외부 서비스의 이용료",
              "콘텐츠의 제작과 대량 입력",
            ],
          },
        ),
      ],
    },
    {
      key: "term",
      title: "계약 기간과 자동 갱신",
      body: [
        ol(
          `계약 기간은 ${c.term}.`,
          "계약 기간이 끝나기 30일 전까지 어느 쪽도 서면으로 종료 의사를 알리지 않으면 이 계약은 같은 조건으로 1년씩 자동 연장된다.",
          "연장할 때 양 당사자는 유지보수료와 업무 범위를 다시 협의할 수 있으며, 합의가 되지 않으면 기존 조건으로 연장된다.",
        ),
      ],
    },
    {
      key: "fee",
      title: "유지보수료와 지급 방법",
      body: [
        ol(
          `월 유지보수료는 ${koreanAmount(fee)}(${formatWon(fee)}, 부가가치세 포함)으로 한다.`,
          `"을"은 매월 말일에 그달의 유지보수료를 청구하고, "갑"은 청구일부터 7일 이내에 ${account}`,
          "계약 기간이 한 달에 못 미치는 달의 유지보수료는 일 단위로 계산한다.",
          `"갑"이 지급 기일을 지나도록 유지보수료를 지급하지 않으면 "을"은 서면으로 알린 뒤 지급될 때까지 업무를 멈출 수 있다. 지급이 늦어진 금액에는 연 6%의 지연이자를 더한다.`,
        ),
      ],
    },
    {
      key: "sla",
      title: "요청 접수와 처리 기준",
      body: [
        ol(
          "요청은 양 당사자가 정한 소통 창구(메신저, 전자우편 등)로 접수하며, 영업시간은 공휴일을 뺀 평일 오전 10시부터 오후 6시까지로 한다.",
          `"을"은 요청을 다음 등급으로 나누어 처리한다. 응답은 접수를 확인하고 조치 계획을 알리는 것을 말한다.`,
        ),
        table(
          ["등급", "예시", "응답", "조치 목표"],
          ["긴급", "서비스 접속 불가, 결제·로그인 장애, 데이터 유출 의심", "영업시간 중 2시간 이내", "24시간 이내 임시 복구"],
          ["일반", "일부 기능 오류, 특정 화면 깨짐", "1영업일 이내", "5영업일 이내 수정"],
          ["요청", "문구·이미지 교체, 설정 변경, 단순 수정", "2영업일 이내", "협의한 일정"],
        ),
        ol(
          "영업시간 밖에 생긴 긴급 장애는 가능한 범위에서 대응하며, 다음 영업일 시작 시각부터 제2항의 시간을 센다.",
          "외부 서비스(클라우드, 결제대행, 앱 마켓 등)의 장애로 생긴 문제는 그 서비스가 복구되는 대로 조치하며, 조치 목표 시간에 넣지 않는다.",
        ),
      ],
    },
    {
      key: "billing",
      title: "무상 처리와 유상 처리",
      body: [
        ol(
          `장애 복구와 결함 수정은 작업 시간과 관계없이 유지보수료에 포함한다. 다만 원인이 "갑" 또는 제3자의 임의 수정이면 제3항에 따른다.`,
          hours > 0
            ? `단순 운영 요청과 작은 개선은 매월 ${hours}시간까지 유지보수료에 포함하며, 쓰지 않은 시간은 다음 달로 넘기지 않는다.`
            : "단순 운영 요청과 작은 개선은 건별로 작업 시간을 협의하여 처리한다.",
          `제2항의 시간을 넘는 작업, 새 기능 개발, 업무 범위 밖의 작업은 "을"이 미리 작업 시간과 비용을 알리고 "갑"이 승인한 뒤에 진행한다. 시간당 단가는 별첨 견적서에 따르며, 정하지 않았으면 양 당사자가 협의한다.`,
          `"을"은 매월 처리 내역(요청, 조치, 작업 시간)을 정리하여 "갑"에게 공유한다.`,
        ),
      ],
    },
    {
      key: "cooperation",
      title: `"갑"의 협조`,
      body: [
        ol(
          `"갑"은 업무에 필요한 서버, 관리자, 외부 서비스의 접근 권한을 "을"에게 제공한다.`,
          `"갑"이 직접 또는 제3자를 통해 대상 서비스를 수정하려면 미리 "을"에게 알린다.`,
          `"갑"은 서버·도메인·외부 서비스의 이용료가 밀려 서비스가 멈추지 않도록 결제 상태를 유지한다.`,
        ),
      ],
    },
    {
      key: "costs",
      title: "서버와 외부 서비스",
      body: [
        ol(
          `서버, 도메인, 외부 서비스의 이용료는 "갑"이 부담하며, 계정은 원칙적으로 "갑"의 명의로 한다.`,
          `"을"은 외부 서비스의 요금·정책 변경을 알게 되면 "갑"에게 알리고 대응 방안을 제안한다. 외부 서비스 자체의 장애나 중단은 "을"의 책임이 아니다.`,
        ),
      ],
    },
    {
      key: "security",
      title: "보안과 백업",
      body: [
        ol(
          `"을"은 "갑"에게 받은 접근 정보를 업무 목적으로만 쓰고 안전하게 보관하며, 업무를 맡은 인원 외에는 공유하지 않는다.`,
          `"을"은 백업이 정해진 주기로 이루어지는지 점검하고, 문제가 있으면 "갑"에게 알린다. 데이터 복구는 남아 있는 백업의 범위 안에서 한다.`,
        ),
      ],
    },
    confidentiality(),
    privacy("대상 서비스의 유지보수와 운영 지원"),
    {
      key: "ip",
      title: "결과물의 권리",
      body: [
        `유지보수 중 "을"이 만든 수정 사항과 결과물의 저작재산권은 해당 기간의 대금이 지급된 때에 "갑"에게 이전된다. 다만 "을"이 이전부터 보유하던 기술과 범용 모듈은 제외하며, "갑"은 대상 서비스에 필요한 범위에서 이를 무상으로 쓸 수 있다.`,
      ],
    },
    {
      key: "termination",
      title: "계약 해지",
      body: [
        ol(
          "일방이 계약을 위반하고 서면 시정 요구를 받은 뒤 14일 이내에 시정하지 않으면 상대방은 계약을 해지할 수 있다.",
          "각 당사자는 30일 전에 서면으로 알리고 계약을 중도에 해지할 수 있다. 이 경우 유지보수료는 해지일까지 일 단위로 정산한다.",
          `"갑"이 유지보수료를 2개월 넘게 지급하지 않으면 "을"은 서면 통지로 계약을 해지할 수 있다.`,
        ),
      ],
    },
    {
      key: "transition",
      title: "계약 종료 시 인수인계",
      body: [
        ol(
          `계약이 끝나면 "을"은 처리 중이던 요청의 현황과 운영에 필요한 문서를 "갑"에게 넘기고, "갑"이 지정한 사람에게 1회 인수인계를 한다.`,
          `"을"은 인수인계가 끝나면 보관하던 접근 정보와 자료를 삭제하고, "갑"은 "을"에게 준 계정의 비밀번호를 바꾼다.`,
        ),
      ],
    },
    {
      key: "damages",
      title: "손해배상",
      body: [
        ol(
          "일방이 고의 또는 과실로 이 계약을 위반하여 상대방에게 손해를 입힌 경우 그 손해를 배상한다.",
          "배상액은 고의 또는 중대한 과실이 아닌 한 손해가 생긴 달 직전 3개월 동안의 유지보수료 합계를 넘지 않으며, 간접손해와 영업이익의 상실은 포함하지 않는다.",
        ),
      ],
    },
    forceMajeure(),
    dispute(c),
    misc(),
  ]);
}

// ---------------------------------------------------------------------------
// (d) 기능 추가(변경) 계약서 = 부속 합의서
// ---------------------------------------------------------------------------

function changeContract(input: ContractTemplateInput): BuiltContract {
  const c = ctxOf(input, "계약 체결일부터 양 당사자가 합의한 일정(별첨 일정표 또는 견적서)에 따른 납품일까지로 한다");
  const name = (input.originalContract ?? "").replace(/[\r\n\t]+/g, " ").trim();
  const date = longDate(input.originalDate ?? null);
  const original =
    name && date
      ? `양 당사자가 ${date}에 체결한 "${name}" 계약`
      : name
        ? `양 당사자가 앞서 체결한 "${name}" 계약`
        : date
          ? `양 당사자가 ${date}에 체결한 소프트웨어 개발 계약`
          : "양 당사자가 앞서 체결한 소프트웨어 개발 계약";
  return build([
    {
      key: "purpose",
      title: "목적",
      body: [
        `이 계약은 ${c.client}(이하 "갑")과 ${c.provider}(이하 "을") 사이에 ${original}(이하 "원계약")에 더하여, "${c.project}"(이하 "추가 업무")의 내용과 조건을 정하는 것을 목적으로 한다.`,
      ],
    },
    {
      key: "relation",
      title: "원계약과의 관계",
      body: [
        ol(
          "이 계약은 원계약의 부속 합의서이며, 이 계약에서 정하지 않은 사항은 원계약에 따른다.",
          "추가 업무에 관하여 이 계약과 원계약의 내용이 서로 다르면 이 계약이 우선한다.",
          "이 계약은 원계약의 대금, 일정, 하자보수 등 나머지 조건을 바꾸지 않는다. 다만 {{term}}에서 정한 일정 조정은 그러하지 아니하다.",
        ),
      ],
    },
    {
      key: "scope",
      title: "추가 업무의 범위",
      body: [
        ol(
          "추가 업무의 범위는 별첨 견적서(품목)와 양 당사자가 확인한 요구사항(기능 목록)으로 한다.",
          "추가 업무 때문에 기존 기능이 바뀌는 부분이 있으면 그 내용을 별첨에 함께 적는다.",
          "추가 업무의 범위에 없는 작업은 다시 서면으로 합의한다.",
        ),
      ],
    },
    {
      key: "term",
      title: "일정",
      body: [
        ol(
          `추가 업무의 기간은 ${c.term}.`,
          "추가 업무 때문에 원계약의 납품일이 늦어지면 양 당사자는 원계약의 납품일을 다시 정하며, 그 기간은 원계약의 지체 일수에 넣지 않는다.",
          `"갑"의 자료 제공·확인 지연 등 "을"에게 책임이 없는 사유로 일정이 늦어지면 그 기간만큼 추가 업무의 기간이 연장된다.`,
        ),
      ],
    },
    { key: "payment", title: "추가 금액과 지급 방법", body: [ol(...paymentItems(c, "{{acceptance}}", "추가 금액"))] },
    {
      key: "acceptance",
      title: "검수",
      body: [
        ol(
          `"갑"은 추가 업무의 납품일부터 7일 이내에 검수하고 결과를 서면으로 알린다. 결함의 등급과 보완 절차는 원계약의 검수 조항에 따른다.`,
          `기간 안에 "갑"의 의견이 없거나 "갑"이 추가 업무의 결과물을 실제로 쓰기 시작하면 검수가 완료된 것으로 본다.`,
        ),
      ],
    },
    {
      key: "ip",
      title: "권리와 인도",
      body: [
        `추가 업무 결과물의 권리는 "갑"이 추가 금액을 모두 지급한 때에 "갑"에게 이전되며, 소스코드와 자료의 인도 방식은 원계약에 따른다.`,
      ],
    },
    {
      key: "warranty",
      title: "하자보수",
      body: [
        c.warranty > 0
          ? `"을"은 추가 업무의 검수 완료일부터 ${c.warranty}개월 동안 추가 업무 범위 안에서 발생한 결함을 무상으로 수정한다. 하자보수에서 제외되는 사항은 원계약에 따른다.`
          : "추가 업무의 하자보수 기간은 따로 두지 않으며, 검수 완료 후의 수정은 별도로 협의한다.",
      ],
    },
    {
      key: "delay",
      title: "지체상금과 손해배상",
      body: [
        ol(
          `"을"에게 책임 있는 사유로 추가 업무의 납품이 늦어지면 "을"은 늦어진 하루마다 추가 금액의 1,000분의 1을 지체상금으로 지급한다. 다만 그 합계는 추가 금액의 10%를 넘지 않는다.`,
          "추가 업무에 관한 손해배상액은 고의 또는 중대한 과실이 아닌 한 추가 금액을 넘지 않으며, 간접손해와 영업이익의 상실은 포함하지 않는다.",
        ),
      ],
    },
    {
      key: "termination",
      title: "해지",
      body: [
        ol(
          "양 당사자는 원계약의 해지 사유가 추가 업무에 생기면 이 계약만 따로 해지할 수 있으며, 이 경우 원계약은 영향을 받지 않는다.",
          settleSentence(c),
        ),
      ],
    },
    dispute(c),
    {
      key: "misc",
      title: "기타",
      body: [
        ol(
          "이 계약의 변경은 양 당사자의 서면 합의로만 할 수 있다.",
          "이 계약은 전자 문서로 작성하며, 양 당사자의 전자서명으로 체결된 것으로 본다. 각 당사자는 서명된 문서(PDF)를 보관한다.",
        ),
      ],
    },
  ]);
}

const BUILDERS: Record<ContractTemplateKey, (input: ContractTemplateInput) => BuiltContract> = {
  sw: swContract,
  web: webContract,
  maintenance: maintenanceContract,
  change: changeContract,
};

/** Body + numbered article list (for the "조 n개" preview and tests). */
export function buildContract(key: ContractTemplateKey, input: ContractTemplateInput): BuiltContract {
  return BUILDERS[templateKeyOf(key)](input);
}

export function contractTemplate(input: ContractTemplateInput, key: ContractTemplateKey = DEFAULT_TEMPLATE) {
  return buildContract(key, input).body;
}
