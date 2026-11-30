/**
 * Contract body / 별첨 text format: a small, line-based markdown subset. It is the only
 * stored form (documents.body, documents.annexes[].body) and the print renderer
 * (components/documents/body.tsx) is the single source of truth for how it looks.
 * The admin WYSIWYG editor (Tiptap) converts to/from it with the functions below, so the
 * editor can only produce what the renderer understands.
 *
 *   ## 제1조 (목적)          clause heading (조항 제목)
 *   plain line              paragraph (one line = one paragraph; blank lines are ignored)
 *   1. text / 1) text       numbered item (a new list starts when the number doesn't continue)
 *   - text / · text / * t   bullet
 *   | a | b |               table row; "| --- | --- |" right after the first row = header row
 *   ---pagebreak---         explicit page break (print/PDF), dashed rule on screen
 *   **bold**                inline bold
 *   \x                      literal x for x in \ * | . ) # - ·
 *
 * Server "sanitize" = normalizeRich(): parse + serialize, which keeps only these nodes and
 * caps sizes. Rendering is React text (escaped), never HTML, so nothing here can inject markup.
 */

export type Inline = { text: string; bold?: boolean }[];

export type RichBlock =
  | { type: "heading"; inline: Inline }
  | { type: "p"; inline: Inline }
  | { type: "ol"; start: number; items: Inline[] }
  | { type: "ul"; items: Inline[] }
  | { type: "table"; header: boolean; rows: Inline[][] }
  | { type: "pagebreak" };

export const PAGE_BREAK = "---pagebreak---";
const TABLE_MAX_COLS = 8;
const TABLE_MAX_ROWS = 60;

const HEADING = /^#{1,3}\s+(.*)$/;
const ORDERED = /^(\d{1,3})[.)]\s+(.*)$/;
const BULLET = /^[-*·]\s+(.*)$/;
const TABLE_SEP = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

// ---------------------------------------------------------------------------
// Inline
// ---------------------------------------------------------------------------

const ESCAPABLE = new Set(["\\", "*", "|", ".", ")", "#", "-", "·"]);

/** "**a** b\*" → [{text:"a",bold}, {text:" b*"}]. An unclosed ** stays literal. */
export function parseInline(src: string): Inline {
  // Tokenize: literal chars (escapes resolved) and "**" markers.
  type Tok = { kind: "text"; value: string } | { kind: "star" };
  const toks: Tok[] = [];
  let buf = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\\" && i + 1 < src.length && ESCAPABLE.has(src[i + 1])) {
      buf += src[i + 1];
      i++;
      continue;
    }
    if (c === "*" && src[i + 1] === "*") {
      if (buf) toks.push({ kind: "text", value: buf });
      buf = "";
      toks.push({ kind: "star" });
      i++;
      continue;
    }
    buf += c;
  }
  if (buf) toks.push({ kind: "text", value: buf });

  const stars = toks.filter((t) => t.kind === "star").length;
  // With an odd count the last marker has no partner: print it as "**".
  let unmatchedFrom = stars % 2 === 1 ? stars - 1 : Infinity;
  const out: Inline = [];
  let bold = false;
  let seen = 0;
  const push = (text: string, b: boolean) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && Boolean(last.bold) === b) last.text += text;
    else out.push(b ? { text, bold: true } : { text });
  };
  for (const t of toks) {
    if (t.kind === "text") push(t.value, bold);
    else {
      if (seen === unmatchedFrom) {
        push("**", bold);
        unmatchedFrom = Infinity;
      } else bold = !bold;
      seen++;
    }
  }
  return out;
}

function escapeText(text: string, inTable: boolean) {
  let s = text.replace(/\\/g, "\\\\").replace(/\*/g, "\\*");
  if (inTable) s = s.replace(/\|/g, "\\|");
  return s.replace(/[\r\n\t]+/g, " ");
}

export function serializeInline(inline: Inline, inTable = false) {
  return inline
    .map((r) => {
      const t = escapeText(r.text, inTable);
      if (!r.bold || !t.trim()) return t;
      // Keep surrounding spaces outside the markers so "** a **" never happens.
      const lead = t.match(/^\s*/)![0];
      const trail = t.match(/\s*$/)![0];
      return `${lead}**${t.trim()}**${trail}`;
    })
    .join("");
}

export function inlineText(inline: Inline) {
  return inline.map((r) => r.text).join("");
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

export function parseRich(src: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  const lines = String(src ?? "").replace(/\r\n?/g, "\n").split("\n");
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].trim();
    if (!line) continue;
    const last = blocks[blocks.length - 1];

    if (line === PAGE_BREAK) {
      blocks.push({ type: "pagebreak" });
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
      if (last?.type === "table" && (prevRaw.startsWith("|")) && last.rows.length < TABLE_MAX_ROWS) {
        last.rows.push(cells);
      } else {
        blocks.push({ type: "table", header: false, rows: [cells] });
      }
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ type: "heading", inline: parseInline(heading[1].trim()) });
      continue;
    }
    const ordered = line.match(ORDERED);
    if (ordered) {
      const n = Number(ordered[1]);
      const item = parseInline(ordered[2]);
      if (last?.type === "ol" && n === last.start + last.items.length) last.items.push(item);
      else blocks.push({ type: "ol", start: n, items: [item] });
      continue;
    }
    const bullet = line.match(BULLET);
    if (bullet && !line.startsWith("**")) {
      const item = parseInline(bullet[1]);
      if (last?.type === "ul") last.items.push(item);
      else blocks.push({ type: "ul", items: [item] });
      continue;
    }
    blocks.push({ type: "p", inline: parseInline(line) });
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
function paragraphLine(inline: Inline) {
  const s = serializeInline(inline).trim();
  if (!s) return "";
  if (s === PAGE_BREAK) return `\\${s}`;
  if (/^#{1,3}\s/.test(s) || /^[-·]\s/.test(s) || s.startsWith("|")) return `\\${s}`;
  const ol = s.match(/^(\d{1,3})([.)])(\s.*)$/);
  if (ol) return `${ol[1]}\\${ol[2]}${ol[3]}`;
  return s;
}

export function serializeRich(blocks: RichBlock[]): string {
  const out: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case "heading": {
        const t = serializeInline(b.inline).trim();
        if (!t) break;
        if (out.length) out.push("");
        out.push(`## ${t}`);
        break;
      }
      case "p": {
        const line = paragraphLine(b.inline);
        if (line) out.push(line);
        break;
      }
      // Empty list items (a bullet just created and not typed yet) are dropped: "- " alone
      // would read back as a paragraph "-".
      case "ol":
        b.items
          .map((item) => serializeInline(item).trim())
          .filter(Boolean)
          .forEach((t, i) => out.push(`${b.start + i}. ${t}`));
        break;
      case "ul":
        b.items
          .map((item) => serializeInline(item).trim())
          .filter(Boolean)
          .forEach((t) => out.push(`- ${t}`));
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
    .map((r) => (r.bold ? { type: "text", text: r.text, marks: [{ type: "bold" }] } : { type: "text", text: r.text }));
}

function para(inline: Inline): PMNode {
  const content = inlineToPM(inline);
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
}

export function richToPM(src: string): PMNode {
  const content: PMNode[] = [];
  for (const b of parseRich(src)) {
    switch (b.type) {
      case "heading":
        content.push({ type: "heading", attrs: { level: 2 }, content: inlineToPM(b.inline) });
        break;
      case "p":
        content.push(para(b.inline));
        break;
      case "ol":
        content.push({
          type: "orderedList",
          attrs: { start: b.start },
          content: b.items.map((i) => ({ type: "listItem", content: [para(i)] })),
        });
        break;
      case "ul":
        content.push({ type: "bulletList", content: b.items.map((i) => ({ type: "listItem", content: [para(i)] })) });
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
      const bold = Boolean(n.marks?.some((m) => m.type === "bold"));
      const last = out[out.length - 1];
      if (last && Boolean(last.bold) === bold) last.text += n.text;
      else out.push(bold ? { text: n.text, bold } : { text: n.text });
    } else if (n.type === "hardBreak") {
      out.push({ text: " " });
    } else n.content?.forEach(walk);
  };
  if (node) walk(node);
  return out;
}

export function pmToRich(doc: PMNode): string {
  const blocks: RichBlock[] = [];
  for (const n of doc.content ?? []) {
    switch (n.type) {
      case "heading":
        blocks.push({ type: "heading", inline: pmInline(n) });
        break;
      case "paragraph":
        blocks.push({ type: "p", inline: pmInline(n) });
        break;
      case "orderedList": {
        const start = Math.max(1, Number(n.attrs?.start ?? 1) || 1);
        blocks.push({ type: "ol", start, items: (n.content ?? []).map((li) => pmInline(li)) });
        break;
      }
      case "bulletList":
        blocks.push({ type: "ul", items: (n.content ?? []).map((li) => pmInline(li)) });
        break;
      case "table": {
        const rows = (n.content ?? []).map((row) => (row.content ?? []).map((cell) => pmInline(cell)));
        const header = Boolean(n.content?.[0]?.content?.length && n.content[0].content.every((c) => c.type === "tableHeader"));
        blocks.push({ type: "table", header, rows });
        break;
      }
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
