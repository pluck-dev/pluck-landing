/**
 * Contract body / 별첨 text format: a small, line-based markdown subset. It is the only
 * stored form (documents.body, documents.annexes[].body) and the print renderer
 * (components/documents/body.tsx) is the single source of truth for how it looks.
 * The admin WYSIWYG editor (Tiptap) converts to/from it with the functions below, so the
 * editor can only produce what the renderer understands.
 *
 * Blocks (one line each; blank lines are ignored):
 *   ## 제1조 (목적)          clause heading (조항 제목)
 *   plain line              paragraph (one line = one paragraph)
 *   -> text                 paragraph aligned right        (also "## -> 제목")
 *   -> text <-              paragraph centered             (also "## -> 제목 <-")
 *   1. text / 1) text       numbered item (a new list starts when the number doesn't continue)
 *   - text / · text / * t   bullet
 *     1. text               nested item: 2 spaces per level, 3 levels in total. Printed as
 *       1. text             1. → 가. → 1)  (bullets: · → – → ·). Storage keeps digits.
 *   | a | b |               table row; "| --- | --- |" right after the first row = header row
 *   ***                     horizontal rule (구분선)
 *   ---pagebreak---         explicit page break (print/PDF), dashed rule on screen
 *
 * Inline (pairs; an unpaired marker stays literal text):
 *   **굵게**  *기울임*  __밑줄__  ==형광펜==
 *   \x  literal x for x in \ * | . ) # - · _ =
 *   "*" is always escaped in text. "_" / "=" are escaped only where they could touch a
 *   marker (run edges, or next to the same char), so ordinary text like a_b stays readable.
 *
 * Old bodies stay valid: before this grammar the serializer escaped every "*" and never
 * wrote leading spaces, "***", "-> " or "__" / "==" pairs, so stored text parses the same.
 *
 * Server "sanitize" = normalizeRich(): parse + serialize, which keeps only these nodes and
 * caps sizes. Rendering is React text (escaped), never HTML, so nothing here can inject markup.
 */

export type Mark = "bold" | "italic" | "underline" | "highlight";
export type Run = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; highlight?: boolean };
export type Inline = Run[];
export type Align = "center" | "right";

export type ListItem = { inline: Inline; children?: ListBlock[] };
export type ListBlock = { type: "ol"; start: number; items: ListItem[] } | { type: "ul"; items: ListItem[] };

export type RichBlock =
  | { type: "heading"; inline: Inline; align?: Align }
  | { type: "p"; inline: Inline; align?: Align }
  | ListBlock
  | { type: "table"; header: boolean; rows: Inline[][] }
  | { type: "hr" }
  | { type: "pagebreak" };

export const PAGE_BREAK = "---pagebreak---";
export const HR = "***";
export const LIST_MAX_DEPTH = 3;
const TABLE_MAX_COLS = 8;
const TABLE_MAX_ROWS = 60;

const HEADING = /^#{1,3}\s+(.*)$/;
const ORDERED = /^(\d{1,3})[.)]\s+(.*)$/;
const BULLET = /^[-*·]\s+(.*)$/;
const TABLE_SEP = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

export const MARKS: Mark[] = ["bold", "italic", "underline", "highlight"];
/** Two-char markers are matched before the single "*". */
const MARKERS: [string, Mark][] = [
  ["**", "bold"],
  ["__", "underline"],
  ["==", "highlight"],
  ["*", "italic"],
];
const MARKER_OF: Record<Mark, string> = { bold: "**", underline: "__", highlight: "==", italic: "*" };

// ---------------------------------------------------------------------------
// Inline
// ---------------------------------------------------------------------------

const ESCAPABLE = new Set(["\\", "*", "|", ".", ")", "#", "-", "·", "_", "="]);

const sameMarks = (a: Run, b: Run) => MARKS.every((m) => Boolean(a[m]) === Boolean(b[m]));

function makeRun(text: string, flags: Partial<Record<Mark, boolean>>): Run {
  const r: Run = { text };
  for (const m of MARKS) if (flags[m]) r[m] = true;
  return r;
}

function pushRun(out: Inline, run: Run) {
  if (!run.text) return;
  const last = out[out.length - 1];
  if (last && sameMarks(last, run)) last.text += run.text;
  else out.push(run);
}

/** "**a** b\*" → [{text:"a",bold}, {text:" b*"}]. An unpaired marker stays literal. */
export function parseInline(src: string): Inline {
  type Tok = { kind: "text"; value: string } | { kind: "mark"; mark: Mark; raw: string };
  const toks: Tok[] = [];
  let buf = "";
  outer: for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\" && i + 1 < src.length && ESCAPABLE.has(src[i + 1])) {
      buf += src[i + 1];
      i++;
      continue;
    }
    for (const [raw, mark] of MARKERS) {
      if (src.startsWith(raw, i)) {
        if (buf) toks.push({ kind: "text", value: buf });
        buf = "";
        toks.push({ kind: "mark", mark, raw });
        i += raw.length - 1;
        continue outer;
      }
    }
    buf += c;
  }
  if (buf) toks.push({ kind: "text", value: buf });

  // With an odd count of a marker, its last one has no partner: print it literally.
  const total: Record<string, number> = {};
  for (const t of toks) if (t.kind === "mark") total[t.mark] = (total[t.mark] ?? 0) + 1;
  const seen: Record<string, number> = {};
  const on: Partial<Record<Mark, boolean>> = {};
  const out: Inline = [];
  for (const t of toks) {
    if (t.kind === "text") {
      pushRun(out, makeRun(t.value, on));
      continue;
    }
    const n = (seen[t.mark] = (seen[t.mark] ?? 0) + 1);
    if (total[t.mark] % 2 === 1 && n === total[t.mark]) pushRun(out, makeRun(t.raw, on));
    else on[t.mark] = !on[t.mark];
  }
  return out;
}

/** "_" / "=" next to the same char or at a run edge could form a marker: escape those. */
function escapePairChar(s: string, ch: string) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === ch && (i === 0 || i === s.length - 1 || s[i - 1] === ch || s[i + 1] === ch)) out += `\\${c}`;
    else out += c;
  }
  return out;
}

function escapeText(text: string, inTable: boolean) {
  let s = text.replace(/[\r\n\t]+/g, " ").replace(/\\/g, "\\\\").replace(/\*/g, "\\*");
  if (inTable) s = s.replace(/\|/g, "\\|");
  s = escapePairChar(s, "_");
  return escapePairChar(s, "=");
}

/** Formatted runs never start/end with spaces ("** a **" never happens): move them out. */
function tidyRuns(inline: Inline): Inline {
  const out: Inline = [];
  for (const r of inline) {
    if (!r.text) continue;
    if (!MARKS.some((m) => r[m])) {
      pushRun(out, { text: r.text });
      continue;
    }
    const lead = r.text.match(/^\s*/)![0];
    const trail = r.text.length > lead.length ? r.text.match(/\s*$/)![0] : "";
    const core = r.text.slice(lead.length, r.text.length - trail.length);
    pushRun(out, { text: lead });
    pushRun(out, core ? { ...r, text: core } : { text: "" });
    pushRun(out, { text: trail });
  }
  return out;
}

export function serializeInline(inline: Inline, inTable = false) {
  let s = "";
  let on: Partial<Record<Mark, boolean>> = {};
  const toggle = (next: Partial<Record<Mark, boolean>>) => {
    // Each marker kind appears at most once per boundary, so the order never matters to the
    // parser; closing first (innermost first) just reads more naturally.
    for (const m of [...MARKS].reverse()) if (on[m] && !next[m]) s += MARKER_OF[m];
    for (const m of MARKS) if (!on[m] && next[m]) s += MARKER_OF[m];
    on = next;
  };
  for (const r of tidyRuns(inline)) {
    toggle(r);
    s += escapeText(r.text, inTable);
  }
  toggle({});
  return s;
}

export function inlineText(inline: Inline) {
  return inline.map((r) => r.text).join("");
}

// ---------------------------------------------------------------------------
// Alignment ("-> text" right, "-> text <-" center)
// ---------------------------------------------------------------------------

function splitAlign(s: string): { align?: Align; rest: string } {
  if (!/^->\s/.test(s)) return { rest: s };
  const rest = s.replace(/^->\s+/, "");
  const center = rest.match(/^(.*?)\s+<-$/);
  if (center) return { align: "center", rest: center[1] };
  return { align: "right", rest };
}

function withAlign(text: string, align: Align | undefined) {
  if (!align) return text;
  // A trailing "<-" inside the text must not read as the centre marker.
  const body = text.replace(/<-$/, "<\\-");
  return align === "center" ? `-> ${body} <-` : `-> ${body}`;
}

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "\\" && i + 1 < s.length) {
      cur += s[i] + s[i + 1];
      i++;
    } else if (s[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else cur += s[i];
  }
  cells.push(cur.trim());
  return cells;
}

function indentLevel(raw: string) {
  const lead = raw.match(/^[ \t]*/)![0].replace(/\t/g, "  ");
  return Math.min(LIST_MAX_DEPTH - 1, Math.floor(lead.length / 2));
}

const isList = (b: RichBlock | undefined): b is ListBlock => b?.type === "ol" || b?.type === "ul";

/** Lists open at the end of a top-level list: [level 0, level 1, …] via the last items. */
function openPath(top: ListBlock): ListBlock[] {
  const path: ListBlock[] = [top];
  for (;;) {
    const cur = path[path.length - 1];
    const child = cur.items[cur.items.length - 1]?.children?.at(-1);
    if (!child || path.length >= LIST_MAX_DEPTH) return path;
    path.push(child);
  }
}

/** True when an item of `kind` numbered `n` continues `list` (same kind, next number). */
function continues(list: ListBlock | undefined, kind: "ol" | "ul", n: number) {
  if (!list || list.type !== kind) return false;
  return kind === "ul" || n === (list as { start: number }).start + list.items.length;
}

function newList(kind: "ol" | "ul", n: number, item: ListItem): ListBlock {
  return kind === "ol" ? { type: "ol", start: n, items: [item] } : { type: "ul", items: [item] };
}

export function parseRich(src: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  const lines = String(src ?? "").replace(/\r\n?/g, "\n").split("\n");
  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li];
    const line = raw.trim();
    if (!line) continue;
    const last = blocks[blocks.length - 1];

    if (line === PAGE_BREAK) {
      blocks.push({ type: "pagebreak" });
      continue;
    }
    if (line === HR) {
      blocks.push({ type: "hr" });
      continue;
    }
    if (line.startsWith("|")) {
      if (TABLE_SEP.test(line)) {
        // Separator: marks the previous single row as the header.
        if (last?.type === "table" && last.rows.length === 1) last.header = true;
        continue;
      }
      const cells = splitRow(line).slice(0, TABLE_MAX_COLS).map(parseInline);
      const prevRaw = lines[li - 1]?.trim() ?? "";
      if (last?.type === "table" && prevRaw.startsWith("|") && last.rows.length < TABLE_MAX_ROWS) {
        last.rows.push(cells);
      } else {
        blocks.push({ type: "table", header: false, rows: [cells] });
      }
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      const { align, rest } = splitAlign(heading[1].trim());
      blocks.push({ type: "heading", inline: parseInline(rest), ...(align ? { align } : {}) });
      continue;
    }
    const ordered = line.match(ORDERED);
    const bullet = ordered ? null : !line.startsWith("**") ? line.match(BULLET) : null;
    if (ordered || bullet) {
      const kind = ordered ? "ol" : "ul";
      const n = ordered ? Number(ordered[1]) : 0;
      const item: ListItem = { inline: parseInline(ordered ? ordered[2] : bullet![1]) };
      if (!isList(last)) {
        blocks.push(newList(kind, n, item));
        continue;
      }
      const path = openPath(last);
      const level = Math.min(indentLevel(raw), path.length);
      if (level === 0) {
        if (continues(last, kind, n)) last.items.push(item);
        else blocks.push(newList(kind, n, item));
        continue;
      }
      const parent = path[level - 1].items[path[level - 1].items.length - 1];
      const children = (parent.children ??= []);
      const target = children[children.length - 1];
      if (continues(target, kind, n)) target.items.push(item);
      else children.push(newList(kind, n, item));
      continue;
    }
    const { align, rest } = splitAlign(line);
    blocks.push({ type: "p", inline: parseInline(rest), ...(align ? { align } : {}) });
  }
  // Normalize table shape: every row has the same number of cells.
  for (const b of blocks) {
    if (b.type !== "table") continue;
    const cols = Math.max(1, ...b.rows.map((r) => r.length));
    b.rows = b.rows.map((r) => [...r, ...Array.from({ length: cols - r.length }, () => [] as Inline)]);
  }
  return blocks;
}

/** Paragraph text that would otherwise read as a block marker gets a leading escape. */
function paragraphLine(inline: Inline, align?: Align) {
  const s = serializeInline(inline).trim();
  if (!s) return "";
  if (align) return withAlign(s, align);
  if (s === PAGE_BREAK) return `\\${s}`;
  if (/^#{1,3}\s/.test(s) || /^[-·]\s/.test(s) || s.startsWith("|") || /^->\s/.test(s)) return `\\${s}`;
  const ol = s.match(/^(\d{1,3})([.)])(\s.*)$/);
  if (ol) return `${ol[1]}\\${ol[2]}${ol[3]}`;
  return s;
}

function serializeList(list: ListBlock, level: number, out: string[]) {
  const pad = "  ".repeat(level);
  let n = list.type === "ol" ? list.start : 0;
  for (const item of list.items) {
    const t = serializeInline(item.inline).trim();
    // Empty items (a bullet just created and not typed yet) are dropped: "- " alone would read
    // back as a paragraph "-". Their sub-lists stay, attached to the previous item.
    if (t) out.push(list.type === "ol" ? `${pad}${n++}. ${t}` : `${pad}- ${t}`);
    const depth = Math.min(level + 1, LIST_MAX_DEPTH - 1);
    for (const child of item.children ?? []) serializeList(child, t ? depth : level, out);
  }
}

export function serializeRich(blocks: RichBlock[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case "heading": {
        const t = serializeInline(b.inline).trim();
        if (!t) break;
        if (out.length) out.push("");
        out.push(`## ${b.align ? withAlign(t, b.align) : /^->\s/.test(t) ? `\\${t}` : t}`);
        break;
      }
      case "p": {
        const line = paragraphLine(b.inline, b.align);
        if (line) out.push(line);
        break;
      }
      case "ol":
      case "ul":
        serializeList(b, 0, out);
        break;
      case "table": {
        if (!b.rows.length) break;
        const row = (cells: Inline[]) => `| ${cells.map((c) => serializeInline(c, true).trim()).join(" | ")} |`;
        b.rows.forEach((cells, i) => {
          out.push(row(cells));
          if (i === 0 && b.header) out.push(`| ${cells.map(() => "---").join(" | ")} |`);
        });
        break;
      }
      case "hr":
        out.push(HR);
        break;
      case "pagebreak":
        out.push(PAGE_BREAK);
        break;
    }
    // A table must not swallow the next table: keep a blank line after each block that ends one.
    if (b.type === "table") out.push("");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Server-side allow-list: whatever came in, only supported nodes survive. */
export function normalizeRich(src: string, maxLength = 60000) {
  return serializeRich(parseRich(String(src ?? "").slice(0, maxLength * 2))).slice(0, maxLength);
}

/** "별첨 1", "별첨 2" mentioned in a text (to warn when the annex list doesn't match). */
export function annexMentions(src: string): number[] {
  const found = new Set<number>();
  for (const m of String(src ?? "").matchAll(/별첨\s*(\d{1,2})/g)) found.add(Number(m[1]));
  return [...found].sort((a, b) => a - b);
}

/** Printed label of a list item: 1. → 가. → 1) for numbers, · → – → · for bullets. */
const HANGUL = "가나다라마바사아자차카타파하";
export function listLabel(kind: "ol" | "ul", level: number, n: number) {
  if (kind === "ul") return level === 1 ? "–" : "·";
  if (level === 1) return `${n >= 1 && n <= HANGUL.length ? HANGUL[n - 1] : n}.`;
  if (level >= 2) return `${n})`;
  return `${n}.`;
}

// ---------------------------------------------------------------------------
// 조 번호 다시 매기기
// ---------------------------------------------------------------------------

const ARTICLE_HEADING = /^(#{1,3}\s+(?:->\s+)?)제\s*(\d{1,3})\s*조/;
/** "제N조" not preceded by a law name ("「개인정보 보호법」 제26조", "민법 제160조"). */
const ARTICLE_REF = /(「[^」]*」\s*|(?:법|법률|령|규칙|규정|약관|원계약|원계약서)\s+)?제(\d{1,3})조/g;

/**
 * Renumber `## 제N조` headings 1, 2, 3… in order and rewrite in-body references "제N조" to
 * match. References to numbers that weren't a heading, and references that follow a law name
 * (「…」 제N조, …법 제N조, 원계약 제N조), are left alone. If a number was used by two headings, references
 * follow the first one. Returns the new text and how many headings changed.
 */
export function renumberArticles(src: string): { text: string; changed: number; total: number } {
  const lines = String(src ?? "").split("\n");
  const map = new Map<number, number>();
  let next = 0;
  let changed = 0;
  const headingIdx = new Set<number>();
  lines.forEach((line, i) => {
    const m = line.trim().match(ARTICLE_HEADING);
    if (!m) return;
    headingIdx.add(i);
    const old = Number(m[2]);
    next++;
    if (!map.has(old)) map.set(old, next);
    if (old !== next) changed++;
  });
  if (!next) return { text: src, changed: 0, total: 0 };
  let n = 0;
  const out = lines.map((line, i) => {
    if (headingIdx.has(i)) {
      n++;
      const num = n;
      const head = line.replace(/^(\s*)/, "");
      const lead = line.slice(0, line.length - head.length);
      const renumbered = head.replace(ARTICLE_HEADING, (_all, pre: string) => `${pre}제${num}조`);
      // The rest of the heading text may still reference other articles.
      const m = renumbered.match(ARTICLE_HEADING)!;
      return lead + m[0] + replaceRefs(renumbered.slice(m[0].length), map);
    }
    return replaceRefs(line, map);
  });
  return { text: out.join("\n"), changed, total: next };
}

function replaceRefs(text: string, map: Map<number, number>) {
  return text.replace(ARTICLE_REF, (all, law: string | undefined, num: string) => {
    if (law) return all;
    const to = map.get(Number(num));
    return to === undefined ? all : `제${to}조`;
  });
}

// ---------------------------------------------------------------------------
// Tiptap (ProseMirror JSON) <-> blocks. Kept here (no Tiptap import) so it is testable
// and the same code the server could use.
// ---------------------------------------------------------------------------

export type PMNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PMNode[];
  text?: string;
  marks?: { type: string }[];
};

function inlineToPM(inline: Inline): PMNode[] {
  return inline
    .filter((r) => r.text)
    .map((r) => {
      const marks = MARKS.filter((m) => r[m]).map((type) => ({ type }));
      return marks.length ? { type: "text", text: r.text, marks } : { type: "text", text: r.text };
    });
}

function para(inline: Inline, align?: Align): PMNode {
  const content = inlineToPM(inline);
  const node: PMNode = { type: "paragraph" };
  if (align) node.attrs = { textAlign: align };
  if (content.length) node.content = content;
  return node;
}

function listToPM(list: ListBlock): PMNode {
  const items = list.items.map((item) => ({
    type: "listItem",
    content: [para(item.inline), ...(item.children ?? []).map(listToPM)],
  }));
  return list.type === "ol"
    ? { type: "orderedList", attrs: { start: list.start }, content: items }
    : { type: "bulletList", content: items };
}

export function richToPM(src: string): PMNode {
  const content: PMNode[] = [];
  for (const b of parseRich(src)) {
    switch (b.type) {
      case "heading":
        content.push({
          type: "heading",
          attrs: { level: 2, ...(b.align ? { textAlign: b.align } : {}) },
          content: inlineToPM(b.inline),
        });
        break;
      case "p":
        content.push(para(b.inline, b.align));
        break;
      case "ol":
      case "ul":
        content.push(listToPM(b));
        break;
      case "table":
        content.push({
          type: "table",
          content: b.rows.map((cells, r) => ({
            type: "tableRow",
            content: cells.map((c) => ({
              type: b.header && r === 0 ? "tableHeader" : "tableCell",
              content: [para(c)],
            })),
          })),
        });
        break;
      case "hr":
        content.push({ type: "horizontalRule" });
        break;
      case "pagebreak":
        content.push({ type: "pageBreak" });
        break;
    }
  }
  if (!content.length) content.push({ type: "paragraph" });
  return { type: "doc", content };
}

function pmInline(node: PMNode | undefined): Inline {
  const out: Inline = [];
  const walk = (n: PMNode) => {
    if (n.type === "text" && n.text) {
      const flags: Partial<Record<Mark, boolean>> = {};
      for (const m of n.marks ?? []) if ((MARKS as string[]).includes(m.type)) flags[m.type as Mark] = true;
      pushRun(out, makeRun(n.text, flags));
    } else if (n.type === "hardBreak") {
      pushRun(out, { text: " " });
    } else if (n.type === "orderedList" || n.type === "bulletList") {
      // Sub-lists are handled by pmList, not flattened into the item text.
    } else n.content?.forEach(walk);
  };
  if (node) walk(node);
  return out;
}

function pmAlign(node: PMNode): Align | undefined {
  const a = node.attrs?.textAlign;
  return a === "center" || a === "right" ? a : undefined;
}

function pmList(n: PMNode): ListBlock {
  const items: ListItem[] = (n.content ?? []).map((li) => {
    const lists = (li.content ?? []).filter((c) => c.type === "orderedList" || c.type === "bulletList");
    const item: ListItem = { inline: pmInline(li) };
    if (lists.length) item.children = lists.map(pmList);
    return item;
  });
  if (n.type === "orderedList") return { type: "ol", start: Math.max(1, Number(n.attrs?.start ?? 1) || 1), items };
  return { type: "ul", items };
}

export function pmToRich(doc: PMNode): string {
  const blocks: RichBlock[] = [];
  for (const n of doc.content ?? []) {
    switch (n.type) {
      case "heading": {
        const align = pmAlign(n);
        blocks.push({ type: "heading", inline: pmInline(n), ...(align ? { align } : {}) });
        break;
      }
      case "paragraph": {
        const align = pmAlign(n);
        blocks.push({ type: "p", inline: pmInline(n), ...(align ? { align } : {}) });
        break;
      }
      case "orderedList":
      case "bulletList":
        blocks.push(pmList(n));
        break;
      case "table": {
        const rows = (n.content ?? []).map((row) => (row.content ?? []).map((cell) => pmInline(cell)));
        const header = Boolean(n.content?.[0]?.content?.length && n.content[0].content.every((c) => c.type === "tableHeader"));
        blocks.push({ type: "table", header, rows });
        break;
      }
      case "horizontalRule":
        blocks.push({ type: "hr" });
        break;
      case "pageBreak":
        blocks.push({ type: "pagebreak" });
        break;
      default:
        // Anything else (pasted content the schema let through) becomes plain paragraphs.
        if (n.content) blocks.push({ type: "p", inline: pmInline(n) });
    }
  }
  return serializeRich(blocks);
}
