// Contract body light markdown (lib/documents/rich.ts): parse ↔ serialize ↔ Tiptap JSON must be
// lossless for everything the editor can produce, and old stored bodies must read the same.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  annexMentions,
  inlineText,
  listLabel,
  normalizeRich,
  parseInline,
  parseRich,
  pmToRich,
  renumberArticles,
  richToPM,
  serializeInline,
  serializeRich,
} from "../lib/documents/rich.ts";
import { displayLine } from "../lib/documents/diff.ts";

/** Canonical text is a fixed point of every conversion. */
function lossless(src, msg) {
  const n = normalizeRich(src);
  assert.equal(normalizeRich(n), n, `${msg}: normalize idempotent`);
  assert.equal(pmToRich(richToPM(n)), n, `${msg}: Tiptap round trip`);
  assert.deepEqual(parseRich(serializeRich(parseRich(n))), parseRich(n), `${msg}: blocks round trip`);
  return n;
}

test("old grammar still parses the same (pre-editor bodies)", () => {
  const tricky = String.raw`## 제1조 (**목적**)
일반 문단 **굵게** 그리고 별표 \* 하나, 역슬래시 \\ 끝
1\. 이건 목록이 아님
\- 이것도 문단
\| 파이프로 시작
1. 하나
2. 둘
1. 새 목록
- 글머리 **b**

| 항목 | 내용 |
| --- | --- |
| 범위 | a \| b |
| **굵게** | |

| 헤더없음 | x |

---pagebreak---
\---pagebreak---
끝 ** 닫히지 않음`;
  const b = parseRich(tricky);
  assert.equal(b[2].type, "p");
  assert.equal(b[3].type, "p");
  assert.equal(b[4].type, "p");
  assert.equal(b[5].type, "ol");
  assert.equal(b[6].type, "ol");
  assert.equal(b[6].start, 1);
  assert.deepEqual(b[0].inline, [{ text: "제1조 (" }, { text: "목적", bold: true }, { text: ")" }]);
  assert.equal(inlineText(parseInline("끝 ** 닫히지 않음")), "끝 ** 닫히지 않음");
  const s = lossless(tricky, "tricky");
  assert.deepEqual(parseRich(s), b);
  // Old serializer output is already canonical.
  const old = "## 제1조 (목적)\n이 계약은 a_b c=d 이다.\n1. 하나\n- 둘";
  assert.equal(normalizeRich(old), old);
  assert.equal(normalizeRich("<script>alert(1)</script>\n# 제목"), "<script>alert(1)</script>\n\n## 제목");
  assert.deepEqual(annexMentions("세부 범위는 별첨 1에 따르고 별첨2 참고"), [1, 2]);
});

test("inline marks: bold, italic, underline, highlight, overlaps", () => {
  assert.deepEqual(parseInline("**굵게** *기울임* __밑줄__ ==형광펜=="), [
    { text: "굵게", bold: true },
    { text: " " },
    { text: "기울임", italic: true },
    { text: " " },
    { text: "밑줄", underline: true },
    { text: " " },
    { text: "형광펜", highlight: true },
  ]);
  // ***x*** = bold + italic; overlapping ranges are fine.
  assert.deepEqual(parseInline("***둘 다***"), [{ text: "둘 다", bold: true, italic: true }]);
  const runs = [
    { text: "가", bold: true },
    { text: "나", bold: true, italic: true },
    { text: "다", italic: true, underline: true },
    { text: "라", highlight: true, underline: true },
    { text: "마" },
  ];
  const s = serializeInline(runs);
  assert.deepEqual(parseInline(s), runs, s);
  // Spaces never sit inside markers.
  assert.equal(serializeInline([{ text: "a" }, { text: " b ", underline: true }, { text: "c" }]), "a __b__ c");
  // Unpaired markers stay literal.
  assert.equal(inlineText(parseInline("a __ b")), "a __ b");
  assert.equal(inlineText(parseInline("x == y")), "x == y");
  assert.equal(inlineText(parseInline("2 * 3")), "2 * 3");
});

test("escaping: _ = * \\ | and marker look-alikes", () => {
  const cases = [
    "snake_case 와 a__b 와 __앞뒤__ 그리고 끝_",
    "a == b, c=d, ==, ===, x=",
    "별 * 하나 ** 둘 *** 셋",
    "역슬래시 \\ 와 \\_ 와 \\*",
    "_",
    "=",
    "__",
    "한글 _밑줄 아님_ =강조 아님=",
  ];
  for (const text of cases) {
    for (const marks of [{}, { bold: true }, { underline: true }, { highlight: true }, { italic: true }]) {
      const runs = [{ text: "앞", ...marks }, { text }, { text: "뒤", ...marks }];
      const s = serializeInline(runs);
      assert.equal(inlineText(parseInline(s)), `앞${text}뒤`, `${JSON.stringify(marks)} ${s}`);
      assert.deepEqual(parseInline(s), parseInline(serializeInline(parseInline(s))), s);
    }
    lossless(`${text}`, `paragraph ${text}`);
    lossless(`| ${text.replace(/\|/g, "\\|")} | b |`, `cell ${text}`);
  }
  // Text inside a marked run that touches the marker char.
  const runs = [{ text: "_x_", underline: true }, { text: "==y==", highlight: true }];
  assert.deepEqual(parseInline(serializeInline(runs)), runs, serializeInline(runs));
});

test("alignment: right / center on paragraphs and headings", () => {
  const src = "-> 2026년 12월 1일\n-> **계약서** <-\n## -> 별지 <-\n## -> 오른쪽 제목\n일반";
  const b = parseRich(src);
  assert.deepEqual(b[0], { type: "p", inline: [{ text: "2026년 12월 1일" }], align: "right" });
  assert.deepEqual(b[1], { type: "p", inline: [{ text: "계약서", bold: true }], align: "center" });
  assert.equal(b[2].type, "heading");
  assert.equal(b[2].align, "center");
  assert.equal(b[3].align, "right");
  assert.equal(b[4].align, undefined);
  lossless(src, "align");
  // Text that merely looks like a marker.
  for (const text of ["-> 화살표로 시작", "끝이 <-", "-> 둘 다 <-", "->붙임"]) {
    for (const align of [undefined, "center", "right"]) {
      const s = serializeRich([{ type: "p", inline: [{ text }], ...(align ? { align } : {}) }]);
      const p = parseRich(s)[0];
      assert.equal(inlineText(p.inline), text, s);
      assert.equal(p.align, align, s);
      lossless(s, s);
    }
  }
  assert.equal(displayLine("-> **계약서** <-"), "계약서");
  assert.equal(displayLine("## -> 별지 <-"), "별지");
});

test("nested lists: 3 levels, numbering, mixed kinds, Korean", () => {
  const src = [
    "1. 기획",
    "  1. 요구사항 정의서",
    "  2. 화면 설계서",
    "    1. 메인",
    "    2. 관리자",
    "  - 참고 자료",
    "2. 디자인",
    "  - 시안 **2회** 수정",
    "    - 추가 수정은 __유상__",
    "3. 개발",
  ].join("\n");
  const b = parseRich(src);
  assert.equal(b.length, 1);
  const ol = b[0];
  assert.equal(ol.items.length, 3);
  assert.equal(ol.items[0].children.length, 2, "ol then ul under 기획");
  assert.equal(ol.items[0].children[0].items[1].children[0].items.length, 2);
  assert.equal(ol.items[1].children[0].type, "ul");
  assert.equal(lossless(src, "nested"), src);
  assert.equal(listLabel("ol", 0, 3), "3.");
  assert.equal(listLabel("ol", 1, 1), "가.");
  assert.equal(listLabel("ol", 1, 14), "하.");
  assert.equal(listLabel("ol", 1, 15), "15.");
  assert.equal(listLabel("ol", 2, 2), "2)");
  assert.equal(listLabel("ul", 1, 1), "–");
  // Deeper than 3 levels is clamped to the third level.
  assert.equal(normalizeRich("1. a\n  1. b\n    1. c\n      2. d"), "1. a\n  1. b\n    1. c\n    2. d");
  lossless("1. a\n  1. b\n    1. c\n      1. d", "deep");
  // Indented line with no list above starts a top-level list.
  assert.equal(normalizeRich("문단\n  1. x"), "문단\n1. x");
  // A level can only go one deeper than the item above.
  assert.equal(normalizeRich("1. a\n      1. b"), "1. a\n  1. b");
  // Tiptap shape: listItem = paragraph + sub-lists.
  const pm = richToPM("1. a\n  - b");
  assert.equal(pm.content[0].content[0].content[1].type, "bulletList");
  // Empty items are dropped, their sub-items stay.
  const s = pmToRich({
    type: "doc",
    content: [
      {
        type: "orderedList",
        attrs: { start: 1 },
        content: [
          { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }] },
          {
            type: "listItem",
            content: [
              { type: "paragraph" },
              { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "b" }] }] }] },
            ],
          },
        ],
      },
    ],
  });
  assert.equal(normalizeRich(s), s);
});

test("tables with new marks inside cells, header toggle, hr", () => {
  const src = [
    "| 단계 | __산출물__ | 확인 |",
    "| --- | --- | --- |",
    "| **기획** | ==요구사항 정의서== | *5영업일* |",
    "| a\\|b | x_y | 1. 아님 |",
    "",
    "***",
    "| 머리글 없음 | 2 |",
    "",
    "---pagebreak---",
  ].join("\n");
  const b = parseRich(src);
  assert.equal(b[0].header, true);
  assert.deepEqual(b[0].rows[1][1], [{ text: "요구사항 정의서", highlight: true }]);
  assert.equal(inlineText(b[0].rows[2][0]), "a|b");
  assert.equal(b[1].type, "hr");
  assert.equal(b[2].header, false);
  lossless(src, "tables");
  assert.equal(richToPM("***").content[0].type, "horizontalRule");
  assert.equal(pmToRich({ type: "doc", content: [{ type: "horizontalRule" }] }), "***");
  // A paragraph that reads "***" stays text.
  assert.equal(serializeRich([{ type: "p", inline: [{ text: "***" }] }]), "\\*\\*\\*");
  assert.equal(displayLine("***"), "(구분선)");
});

test("Tiptap JSON → markdown: marks, align, unknown nodes", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2, textAlign: "center" }, content: [{ type: "text", text: "제1조 (목적)" }] },
      {
        type: "paragraph",
        attrs: { textAlign: "right" },
        content: [
          { type: "text", text: "굵게", marks: [{ type: "bold" }] },
          { type: "text", text: " 밑줄", marks: [{ type: "underline" }] },
          { type: "text", text: "형광", marks: [{ type: "highlight" }, { type: "italic" }] },
          { type: "text", text: "링크", marks: [{ type: "link" }] },
        ],
      },
      { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "인용" }] }] },
      { type: "paragraph", attrs: { textAlign: "justify" }, content: [{ type: "text", text: "양쪽" }] },
    ],
  };
  const s = pmToRich(doc);
  assert.equal(s, "## -> 제1조 (목적) <-\n-> **굵게** __밑줄__*==형광==*링크\n인용\n양쪽");
  lossless(s, "pm");
});

test("renumberArticles: headings and references, law refs untouched", () => {
  const src = [
    "## 제1조 (목적)",
    "목적",
    "## 제3조 (검수)",
    "제5조에 따른 하자와 제3조 제2항, 「개인정보 보호법」 제3조, 민법 제5조, 원계약 제3조",
    "## 제5조 (하자보수)",
    "제3조의 검수 완료일부터. 제9조는 없는 조.",
    "## 제5조 (중복)",
    "| 제3조 | 제5조 |",
  ].join("\n");
  const { text, changed, total } = renumberArticles(src);
  assert.equal(total, 4);
  assert.equal(changed, 3);
  assert.equal(
    text,
    [
      "## 제1조 (목적)",
      "목적",
      "## 제2조 (검수)",
      "제3조에 따른 하자와 제2조 제2항, 「개인정보 보호법」 제3조, 민법 제5조, 원계약 제3조",
      "## 제3조 (하자보수)",
      "제2조의 검수 완료일부터. 제9조는 없는 조.",
      "## 제4조 (중복)",
      "| 제2조 | 제3조 |",
    ].join("\n"),
  );
  // Already in order: nothing changes.
  assert.deepEqual(renumberArticles(text), { text, changed: 0, total: 4 });
  assert.equal(renumberArticles("문단만").total, 0);
});
