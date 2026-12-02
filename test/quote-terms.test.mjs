// 0013 기본 견적 조건: settings text → new quote 비고.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DEFAULT_QUOTE_TERMS, quoteTermsText, WARRANTY_TOKEN } from "../lib/documents/format.ts";

test("migration default = DEFAULT_QUOTE_TERMS", () => {
  const sql = readFileSync(new URL("../supabase/migrations/0013_quote_paper_fields.sql", import.meta.url), "utf8");
  const m = sql.replace(/\r\n/g, "\n").match(/quote_terms text not null default\n'([^']*)'/);
  assert.ok(m, "default literal found");
  assert.equal(m[1], DEFAULT_QUOTE_TERMS);
});

test("warranty token becomes settings months", () => {
  const text = quoteTermsText(DEFAULT_QUOTE_TERMS, 6);
  assert.ok(text.includes("검수 완료 후 6개월간 개발 범위 안의 결함은 무상으로 수정합니다."));
  assert.ok(!text.includes(WARRANTY_TOKEN));
  assert.equal(text.split("\n").length, 8);
});

test("0 months drops the warranty line", () => {
  const text = quoteTermsText(DEFAULT_QUOTE_TERMS, 0);
  assert.equal(text.split("\n").length, 7);
  assert.ok(!text.includes("무상으로 수정"));
});

test("empty settings text → empty notes", () => {
  assert.equal(quoteTermsText("", 3), "");
  assert.equal(quoteTermsText("직접 쓴 조건", 3), "직접 쓴 조건");
});
