import { HR, inlineText, PAGE_BREAK, parseInline } from "./rich";

/**
 * 계약서 문구 수정 diff: line-level (one light-markdown line = one paragraph / list item /
 * table row / 조항 제목), with a word-level highlight inside changed lines. Pure, no deps;
 * runs on the server page and in the admin client alike.
 */

export type DiffSeg = { text: string; kind: "same" | "add" | "del" };

export type DiffRow =
  | { kind: "same"; text: string; heading: boolean }
  | { kind: "add"; text: string; heading: boolean }
  | { kind: "del"; text: string; heading: boolean }
  | { kind: "change"; before: DiffSeg[]; after: DiffSeg[]; heading: boolean; formatOnly: boolean };

export type DiffView = DiffRow | { kind: "skip"; count: number };

const TABLE_SEP = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;
const MAX_CELLS = 4_000_000;
const MAX_TOKENS = 600;

function lines(src: string) {
  return String(src ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !TABLE_SEP.test(l));
}

/** What a reader sees for one stored line: markers and escapes removed. */
export function displayLine(line: string): string {
  if (line === PAGE_BREAK) return "(페이지 나눔)";
  if (line === HR) return "(구분선)";
  let s = line;
  const heading = s.match(/^#{1,3}\s+(.*)$/);
  if (heading) s = heading[1];
  // Alignment markers ("-> text", "-> text <-") aren't part of the wording.
  if (/^->\s/.test(s)) s = s.replace(/^->\s+/, "").replace(/\s+<-$/, "");
  if (heading || s !== line) return inlineText(parseInline(s));
  else if (s.startsWith("|")) {
    const cells = s.replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/);
    return cells.map((c) => inlineText(parseInline(c.trim()))).join(" | ");
  } else {
    const bullet = s.match(/^[-*·]\s+(.*)$/);
    if (bullet) return `· ${inlineText(parseInline(bullet[1]))}`;
  }
  return inlineText(parseInline(s));
}

const isHeading = (line: string) => /^#{1,3}\s+/.test(line);

type Op<T> = { kind: "same" | "add" | "del"; value: T };

/** Longest-common-subsequence edit script. Common prefix/suffix are trimmed first. */
function lcs<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean): Op<T>[] {
  let start = 0;
  while (start < a.length && start < b.length && eq(a[start], b[start])) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && eq(a[endA - 1], b[endB - 1])) {
    endA--;
    endB--;
  }
  const head: Op<T>[] = a.slice(0, start).map((value) => ({ kind: "same", value }));
  const tail: Op<T>[] = a.slice(endA).map((value) => ({ kind: "same", value }));
  const ma = a.slice(start, endA);
  const mb = b.slice(start, endB);
  const n = ma.length;
  const m = mb.length;
  const mid: Op<T>[] = [];
  if ((n + 1) * (m + 1) > MAX_CELLS) {
    // Too big to align: everything in the middle is replaced.
    for (const value of ma) mid.push({ kind: "del", value });
    for (const value of mb) mid.push({ kind: "add", value });
    return [...head, ...mid, ...tail];
  }
  const w = m + 1;
  const t = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      t[i * w + j] = eq(ma[i], mb[j]) ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (eq(ma[i], mb[j])) {
      mid.push({ kind: "same", value: ma[i] });
      i++;
      j++;
    } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) {
      mid.push({ kind: "del", value: ma[i++] });
    } else {
      mid.push({ kind: "add", value: mb[j++] });
    }
  }
  while (i < n) mid.push({ kind: "del", value: ma[i++] });
  while (j < m) mid.push({ kind: "add", value: mb[j++] });
  return [...head, ...mid, ...tail];
}

function merge(segs: DiffSeg[]): DiffSeg[] {
  const out: DiffSeg[] = [];
  for (const s of segs) {
    const last = out[out.length - 1];
    if (last && last.kind === s.kind) last.text += s.text;
    else if (s.text) out.push({ ...s });
  }
  return out;
}

/** Word-level diff of two display lines (whitespace kept as its own token). */
export function diffWords(before: string, after: string): { before: DiffSeg[]; after: DiffSeg[]; similarity: number } {
  const ta = before.split(/(\s+)/).filter(Boolean);
  const tb = after.split(/(\s+)/).filter(Boolean);
  if (ta.length > MAX_TOKENS || tb.length > MAX_TOKENS) {
    return { before: [{ text: before, kind: "del" }], after: [{ text: after, kind: "add" }], similarity: 0 };
  }
  const ops = lcs(ta, tb, (x, y) => x === y);
  const b: DiffSeg[] = [];
  const a: DiffSeg[] = [];
  let same = 0;
  for (const op of ops) {
    if (op.kind === "same") {
      b.push({ text: op.value, kind: "same" });
      a.push({ text: op.value, kind: "same" });
      if (op.value.trim()) same += op.value.length;
    } else if (op.kind === "del") b.push({ text: op.value, kind: "del" });
    else a.push({ text: op.value, kind: "add" });
  }
  // Whitespace between two changed words reads better highlighted with them.
  const glue = (segs: DiffSeg[], kind: "add" | "del") =>
    segs.map((s, k) =>
      s.kind === "same" && !s.text.trim() && segs[k - 1]?.kind === kind && segs[k + 1]?.kind === kind ? { ...s, kind } : s,
    );
  const visible = Math.max(before.replace(/\s/g, "").length, after.replace(/\s/g, "").length, 1);
  return { before: merge(glue(b, "del")), after: merge(glue(a, "add")), similarity: same / visible };
}

/** Line diff of two stored bodies. Blank lines and table separator rows are ignored. */
export function diffBodies(before: string, after: string): DiffRow[] {
  const ops = lcs(lines(before), lines(after), (x, y) => x === y);
  const rows: DiffRow[] = [];
  let k = 0;
  while (k < ops.length) {
    const op = ops[k];
    if (op.kind === "same") {
      rows.push({ kind: "same", text: displayLine(op.value), heading: isHeading(op.value) });
      k++;
      continue;
    }
    // A run of deletions/additions between two unchanged lines: pair them up in order.
    const dels: string[] = [];
    const adds: string[] = [];
    while (k < ops.length && ops[k].kind !== "same") {
      if (ops[k].kind === "del") dels.push(ops[k].value);
      else adds.push(ops[k].value);
      k++;
    }
    const pairs = Math.min(dels.length, adds.length);
    for (let p = 0; p < pairs; p++) {
      const words = diffWords(displayLine(dels[p]), displayLine(adds[p]));
      const formatOnly = displayLine(dels[p]) === displayLine(adds[p]);
      if (formatOnly || words.similarity >= 0.3) {
        rows.push({
          kind: "change",
          before: words.before,
          after: words.after,
          heading: isHeading(dels[p]) || isHeading(adds[p]),
          formatOnly,
        });
      } else {
        rows.push({ kind: "del", text: displayLine(dels[p]), heading: isHeading(dels[p]) });
        rows.push({ kind: "add", text: displayLine(adds[p]), heading: isHeading(adds[p]) });
      }
    }
    for (const line of dels.slice(pairs)) rows.push({ kind: "del", text: displayLine(line), heading: isHeading(line) });
    for (const line of adds.slice(pairs)) rows.push({ kind: "add", text: displayLine(line), heading: isHeading(line) });
  }
  return rows;
}

export function diffStats(rows: DiffRow[]) {
  let added = 0;
  let removed = 0;
  let changed = 0;
  for (const r of rows) {
    if (r.kind === "add") added++;
    else if (r.kind === "del") removed++;
    else if (r.kind === "change") changed++;
  }
  return { added, removed, changed, total: added + removed + changed };
}

/**
 * Only the changes plus `context` unchanged lines around them; the nearest 조항 제목 above a
 * change is kept too, so the reader knows which 조 it is in. Long unchanged runs → skip.
 */
export function diffWithContext(rows: DiffRow[], context = 1): DiffView[] {
  const keep = new Array<boolean>(rows.length).fill(false);
  rows.forEach((r, i) => {
    if (r.kind === "same") return;
    for (let k = Math.max(0, i - context); k <= Math.min(rows.length - 1, i + context); k++) keep[k] = true;
    for (let k = i; k >= 0; k--) {
      if (rows[k].heading) {
        keep[k] = true;
        break;
      }
    }
  });
  const out: DiffView[] = [];
  let skipped = 0;
  rows.forEach((r, i) => {
    if (keep[i]) {
      if (skipped) out.push({ kind: "skip", count: skipped });
      skipped = 0;
      out.push(r);
    } else skipped++;
  });
  if (skipped) out.push({ kind: "skip", count: skipped });
  return out;
}
