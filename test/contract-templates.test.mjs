// 계약서 템플릿 (lib/documents/template.ts): every template × 선금 100/70/50/0 × 계좌 있음/없음 must be
// canonical light markdown, and every "제N조" / "제M항" reference must point at the right article.
import assert from "node:assert/strict";
import { test } from "node:test";
import { inlineText, normalizeRich, parseRich, pmToRich, renumberArticles, richToPM } from "../lib/documents/rich.ts";
import {
  buildContract,
  contractTemplate,
  CONTRACT_TEMPLATES,
  DEFAULT_TEMPLATE,
  TEMPLATE_KEYS,
  templateKeyOf,
} from "../lib/documents/template.ts";

const ACCOUNT = "카카오뱅크 3333-01-2345678, 예금주 플럭(PLUCK) 심재형";

const base = {
  providerName: "플럭(PLUCK)",
  clientName: "정푸드",
  title: "주문 관리 시스템 개발",
  total: 38500000,
  depositPercent: 50,
  warrantyMonths: 3,
  court: "서울중앙지방법원",
  termStart: null,
  termEnd: null,
};

/** What each {{key}} must point at, judged by the article title (written independently of the templates). */
const TOPIC = {
  acceptance: /검수/,
  requirements: /요구사항/,
  maintenance: /유지보수/,
  phases: /단계/,
  design: /디자인/,
  launch: /오픈|배포/,
  delivery: /인도/,
  warranty: /하자/,
  ip: /지식재산권|권리/,
  term: /기간|일정/,
  force: /불가항력/,
  settlement: /정산/,
  damages: /손해배상/,
  delay: /지체/,
  change: /변경/,
  billing: /유상|무상/,
};

/** Articles of a body: number → { title, maxItem } (top-level 항 count). */
function articlesOf(body) {
  const out = new Map();
  let current = null;
  for (const b of parseRich(body)) {
    if (b.type === "heading") {
      const m = inlineText(b.inline).match(/^제(\d+)조 \((.*)\)$/);
      assert.ok(m, `heading shape: ${inlineText(b.inline)}`);
      current = { n: Number(m[1]), title: m[2], maxItem: 0, text: [] };
      out.set(current.n, current);
    } else if (current && b.type === "ol") {
      current.maxItem = Math.max(current.maxItem, b.start + b.items.length - 1);
    }
  }
  return out;
}

/** Lines of each article (raw markdown), to check references in context. */
function linesByArticle(body) {
  const map = new Map();
  let n = 0;
  for (const line of body.split("\n")) {
    const h = line.match(/^## 제(\d+)조/);
    if (h) n = Number(h[1]);
    else if (n) map.set(n, [...(map.get(n) ?? []), line]);
  }
  return map;
}

function checkReferences(body, label) {
  const arts = articlesOf(body);
  const numbers = [...arts.keys()];
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1), `${label}: 제1조…제N조 in order`);
  for (const [n, lines] of linesByArticle(body)) {
    for (const line of lines) {
      // 「법률」 제N조 / …법 제N조 are statutes, not this contract.
      const text = line.replace(/「[^」]*」\s*제\d+조/g, "").replace(/(법|원계약)\s+제\d+조/g, "");
      for (const m of text.matchAll(/제(\d+)조(?:\s*제(\d+)항)?/g)) {
        const to = arts.get(Number(m[1]));
        assert.ok(to, `${label}: 제${n}조 refers to missing 제${m[1]}조`);
        if (m[2]) assert.ok(Number(m[2]) <= to.maxItem, `${label}: 제${m[1]}조 has no 제${m[2]}항 (${to.title})`);
      }
      for (const m of text.matchAll(/(?<!조\s*)제(\d+)항/g)) {
        assert.ok(Number(m[1]) <= arts.get(n).maxItem, `${label}: 제${n}조 has no 제${m[1]}항 (in "${line.slice(0, 40)}…")`);
      }
    }
  }
  return arts;
}

const variants = [];
for (const key of TEMPLATE_KEYS)
  for (const deposit of [100, 70, 50, 0])
    for (const bank of [ACCOUNT, ""])
      for (const warranty of [3, 0]) variants.push({ key, deposit, bank, warranty });

test("every template × 선금 × 계좌 × 하자보수: canonical, lossless, references resolve", () => {
  for (const { key, deposit, bank, warranty } of variants) {
    const label = `${key}/${deposit}/${bank ? "bank" : "nobank"}/w${warranty}`;
    const input = { ...base, depositPercent: deposit, warrantyMonths: warranty, bankAccount: bank, designRounds: 2 };
    const built = buildContract(key, input);
    const body = built.body;
    assert.equal(body, contractTemplate(input, key));
    assert.equal(normalizeRich(body), body, `${label}: normalizeRich(src) === src`);
    assert.equal(pmToRich(richToPM(body)), body, `${label}: editor round trip`);
    assert.equal(renumberArticles(body).changed, 0, `${label}: numbers already in order`);
    const arts = checkReferences(body, label);
    // Every {{key}} landed on the article it means.
    for (const ref of built.refs) {
      const target = built.articles.find((a) => a.key === ref.to);
      assert.ok(target, `${label}: ref ${ref.to}`);
      assert.match(target.title, TOPIC[ref.to] ?? /.^/, `${label}: {{${ref.to}}} → 제${target.n}조 (${target.title})`);
      assert.equal(arts.get(target.n).title, target.title);
    }
    // Payment branches (the dev-style templates).
    if (CONTRACT_TEMPLATES[key].usesDeposit) {
      if (deposit >= 100) {
        assert.match(body, /전액\(100%\)/, label);
        assert.doesNotMatch(body, /잔금/, label);
        assert.match(body, /이미 지급된 대금을 정산/, label);
      } else if (deposit > 0) {
        assert.match(body, new RegExp(`선금: (계약 금액|제작비|추가 금액)의 ${deposit}%`), label);
        assert.match(body, new RegExp(`잔금: (계약 금액|제작비|추가 금액)의 ${100 - deposit}%`), label);
        assert.match(body, /선금이 입금된 날부터/, label);
      } else {
        assert.match(body, /일시불/, label);
        assert.doesNotMatch(body, /선금/, label);
      }
    }
    if (bank) {
      assert.ok(body.includes(`"을"의 계좌(${ACCOUNT})로`), `${label}: account named`);
      assert.doesNotMatch(body, /지정한 계좌/, label);
    } else assert.match(body, /"을"이 지정한 계좌로/, label);
    assert.ok(body.includes("서울중앙지방법원을 제1심 관할 법원"), `${label}: court`);
    if (CONTRACT_TEMPLATES[key].usesWarranty) {
      assert.match(body, warranty ? new RegExp(`${warranty}개월 동안`) : /하자보수 기간은 따로 두지 않으며/, label);
    }
  }
});

test("default template (a): the detailed items the owner asked for", () => {
  const { body, articles } = buildContract(DEFAULT_TEMPLATE, { ...base, bankAccount: ACCOUNT, designRounds: 3 });
  const titles = articles.map((a) => a.title).join(" | ");
  for (const topic of [
    "개발 단계와 산출물",
    "요구사항 확정과 변경",
    "디자인 시안과 수정",
    "테스트와 검수",
    "오픈과 배포 지원",
    "운영 이관과 관리자 교육",
    "소스코드와 계정 인도",
    "서버와 외부 서비스 비용",
    "하자보수",
    "유지보수",
    "저작인격권과 포트폴리오",
    "비밀유지",
    "개인정보 처리 위탁",
    "지체상금",
    "손해배상",
    "해지 시 정산과 인도",
    "분쟁 해결",
  ])
    assert.ok(titles.includes(topic), topic);
  assert.match(body, /시안 제시 후 3회까지/);
  assert.match(body, /치명: .*\n {2}2\. 주요: .*\n {2}3\. 경미: /, "결함 등급 as 가./나./다. sub-items");
  assert.match(body, /\| 단계 \| 주요 업무 \| 산출물 \| 확인 방법 \|/);
  assert.match(body, /「개인정보 보호법」 제26조/);
  assert.match(body, /계약 금액의 10%를 넘지 않는다/);
  // Same sentence e2e11 checks.
  assert.ok(body.includes(`대금은 "을"의 계좌(${ACCOUNT})로 지급하며, "을"은 대금을 받을 때 세금계산서(또는 현금영수증)를 발행한다.`));
  assert.ok(articles.length >= 30, `sw has ${articles.length} articles`);
});

test("template-specific inputs", () => {
  const m = contractTemplate({ ...base, monthlyFee: 550000, includedHours: 6 }, "maintenance");
  assert.match(m, /월 유지보수료는 일금 오십오만원정\(550,000원, 부가가치세 포함\)/);
  assert.match(m, /매월 6시간까지/);
  assert.match(m, /1년씩 자동 연장/);
  assert.match(m, /\| 긴급 \|/);
  assert.match(m, /계약 기간은 계약 체결일부터 1년으로 한다\./);
  // 0 → falls back to the contract total; hours default 8.
  assert.match(contractTemplate({ ...base, total: 330000 }, "maintenance"), /330,000원, 부가가치세 포함\)으로 한다/);
  assert.match(contractTemplate(base, "maintenance"), /매월 8시간까지/);
  const c1 = contractTemplate({ ...base, originalContract: "PC26-7K3X-9M2A 주문 관리 시스템", originalDate: "2026-10-01" }, "change");
  assert.match(c1, /2026년 10월 1일에 체결한 "PC26-7K3X-9M2A 주문 관리 시스템" 계약\(이하 "원계약"\)/);
  assert.match(contractTemplate(base, "change"), /앞서 체결한 소프트웨어 개발 계약\(이하 "원계약"\)/);
  assert.match(contractTemplate({ ...base, designRounds: 0 }, "web"), /디자인 수정 횟수는 따로 정하지 않으며/);
  assert.match(contractTemplate({ ...base, termStart: "2026-12-01", termEnd: "2027-02-28" }), /2026년 12월 1일부터 2027년 2월 28일까지로 한다/);
  assert.equal(templateKeyOf("nope"), "sw");
  assert.equal(templateKeyOf("web"), "web");
});

test("form values are escaped by the serializer (no stray marks, still canonical)", () => {
  const odd = { ...base, clientName: "**굵게** 주식회사_", title: "a == b __x__ \\ 끝 *", bankAccount: "농협*은행 \\ 1_2 ==3==", court: "수원지방법원" };
  for (const key of TEMPLATE_KEYS) {
    const body = contractTemplate(odd, key);
    assert.equal(normalizeRich(body), body, key);
    const plain = parseRich(body)
      .flatMap((b) => (b.type === "p" ? [inlineText(b.inline)] : b.type === "ol" ? b.items.map((i) => inlineText(i.inline)) : []))
      .join("\n");
    assert.ok(plain.includes("**굵게** 주식회사_"), `${key}: client name literal`);
    if (key !== "maintenance") assert.ok(plain.includes('"a == b __x__ \\ 끝 *"'), `${key}: title literal`);
    for (const b of parseRich(body)) {
      if (b.type === "p") assert.ok(b.inline.every((r) => !r.bold && !r.underline && !r.highlight && !r.italic), `${key}: no marks`);
    }
  }
});

test("article counts", (t) => {
  for (const key of TEMPLATE_KEYS) {
    const n = buildContract(key, base).articles.length;
    t.diagnostic(`${key} ${CONTRACT_TEMPLATES[key].label}: ${n}개조`);
    assert.ok(n >= 10, key);
  }
});

test("별첨 presets are canonical and keep their tables", async () => {
  const { ANNEX_TEXT_PRESETS, ANNEX_PRESET_LABELS } = await import("../lib/documents/options.ts");
  for (const [key, { title, body }] of Object.entries(ANNEX_TEXT_PRESETS)) {
    assert.equal(ANNEX_PRESET_LABELS[key], title, key);
    assert.equal(normalizeRich(body), body, `${key}: canonical`);
    assert.equal(pmToRich(richToPM(body)), body, `${key}: editor round trip`);
    assert.ok(parseRich(body).some((b) => b.type === "table" && b.header), `${key}: has a header table`);
  }
});
