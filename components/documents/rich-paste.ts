/**
 * Paste from Word / 한글(HWP) / Google Docs into the contract editor (rich-editor.tsx).
 * The Tiptap schema already drops what the contract format can't hold; this only reshapes
 * the HTML so the useful parts survive that filter:
 *   - h1, h3–h6 → h2 (조항 제목 is the one heading level)
 *   - Word's fake lists (<p style="mso-list:l0 level2">) and Google Docs' flat lists
 *     (<li aria-level="2">, lists nested straight in lists) → real nested ul/ol, 3 levels max
 *   - table cells and list items → exactly one paragraph each (the format's shape),
 *     colspan/rowspan dropped
 *   - <br> → space (one line = one paragraph in storage)
 * Browser only (DOMParser).
 */

const BLOCK = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "UL", "OL", "TABLE", "TBODY", "THEAD", "TR", "TD", "TH", "BLOCKQUOTE", "SECTION", "ARTICLE"]);
const MAX_LEVEL = 2;

type Entry = { level: number; ordered: boolean; nodes: Node[] };

/** Block children unwrapped into inline nodes, blocks separated by a space. */
function inlineNodes(nodes: Iterable<Node>, doc: Document): Node[] {
  const out: Node[] = [];
  for (const n of Array.from(nodes)) {
    if (n.nodeType === 1 && BLOCK.has((n as Element).tagName)) {
      const inner = inlineNodes(n.childNodes, doc);
      if (inner.length) {
        if (out.length) out.push(doc.createTextNode(" "));
        out.push(...inner);
      }
    } else out.push(n);
  }
  return out;
}

function buildLists(entries: Entry[], doc: Document): Node[] {
  const roots: Node[] = [];
  const lists: (HTMLElement | null)[] = [];
  const items: (HTMLElement | null)[] = [];
  for (const e of entries) {
    let level = Math.max(0, Math.min(MAX_LEVEL, e.level));
    while (level > 0 && !items[level - 1]) level--;
    const tag = e.ordered ? "OL" : "UL";
    let list = lists[level];
    if (!list || list.tagName !== tag) {
      list = doc.createElement(tag);
      if (level === 0) roots.push(list);
      else items[level - 1]!.append(list);
      lists[level] = list;
    }
    const li = doc.createElement("li");
    const p = doc.createElement("p");
    p.append(...inlineNodes(e.nodes, doc));
    li.append(p);
    list.append(li);
    items[level] = li;
    for (let k = level + 1; k <= MAX_LEVEL; k++) {
      lists[k] = null;
      items[k] = null;
    }
  }
  return roots;
}

function collect(list: Element, depth: number, out: Entry[]) {
  const ordered = list.tagName === "OL";
  for (const child of Array.from(list.children)) {
    if (child.tagName === "LI") {
      const aria = Number(child.getAttribute("aria-level"));
      const level = aria >= 1 ? aria - 1 : depth;
      const nodes = Array.from(child.childNodes).filter((n) => !(n.nodeType === 1 && /^(UL|OL)$/.test((n as Element).tagName)));
      out.push({ level, ordered, nodes });
      for (const sub of Array.from(child.children)) if (/^(UL|OL)$/.test(sub.tagName)) collect(sub, depth + 1, out);
    } else if (/^(UL|OL)$/.test(child.tagName)) {
      collect(child, depth + 1, out);
    }
  }
}

const isBlank = (n: Node | null) => Boolean(n && n.nodeType === 3 && !n.textContent?.trim());

function nextElement(n: Node): Element | null {
  let s = n.nextSibling;
  while (s && (isBlank(s) || s.nodeType === 8)) s = s.nextSibling;
  return s && s.nodeType === 1 ? (s as Element) : null;
}

/** Word list paragraph: level (0-based) and whether its marker is a number. */
function wordListInfo(p: Element): { level: number; ordered: boolean } | null {
  const style = p.getAttribute("style") ?? "";
  if (!/mso-list\s*:/i.test(style) || /mso-list\s*:\s*ignore/i.test(style)) return null;
  const level = Number(style.match(/level(\d+)/i)?.[1] ?? 1) - 1;
  let marker = "";
  for (const span of Array.from(p.querySelectorAll("span"))) {
    if (/mso-list\s*:\s*ignore/i.test(span.getAttribute("style") ?? "")) {
      marker = (span.textContent ?? "").replace(/\s+/g, "");
      span.remove();
      break;
    }
  }
  const ordered = /^\(?([0-9]{1,3}|[a-zA-Z]{1,4}|[가-힣])[.)]/.test(marker);
  return { level, ordered };
}

export function cleanPastedHTML(html: string): string {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const body = doc.body;

  body.querySelectorAll("style, script, meta, link, title, xml, o\\:p").forEach((el) => el.remove());

  // Word fake lists: runs of consecutive list paragraphs become one real list.
  for (const p of Array.from(body.querySelectorAll("p"))) {
    if (!p.isConnected) continue;
    const first = wordListInfo(p);
    if (!first) continue;
    const entries: Entry[] = [{ ...first, nodes: Array.from(p.childNodes) }];
    const run: Element[] = [p];
    for (let n = nextElement(p); n && n.tagName === "P"; n = nextElement(n)) {
      const info = wordListInfo(n);
      if (!info) break;
      entries.push({ ...info, nodes: Array.from(n.childNodes) });
      run.push(n);
    }
    const built = buildLists(entries, doc);
    p.before(...built);
    run.forEach((el) => el.remove());
  }

  // Real lists (incl. Google Docs aria-level and ul-in-ul): rebuild from the outermost list,
  // merging lists that sit right next to each other.
  for (const list of Array.from(body.querySelectorAll("ul, ol"))) {
    if (!list.isConnected || list.parentElement?.closest("ul, ol, li")) continue;
    const group: Element[] = [list];
    for (let n = nextElement(list); n && /^(UL|OL)$/.test(n.tagName); n = nextElement(n)) group.push(n);
    const entries: Entry[] = [];
    for (const l of group) collect(l, 0, entries);
    const built = buildLists(entries, doc);
    list.before(...built);
    group.forEach((el) => el.remove());
  }

  for (const h of Array.from(body.querySelectorAll("h1, h3, h4, h5, h6"))) {
    const h2 = doc.createElement("h2");
    const style = h.getAttribute("style");
    if (style) h2.setAttribute("style", style);
    h2.append(...Array.from(h.childNodes));
    h.replaceWith(h2);
  }

  for (const cell of Array.from(body.querySelectorAll("td, th"))) {
    cell.removeAttribute("colspan");
    cell.removeAttribute("rowspan");
    const p = doc.createElement("p");
    p.append(...inlineNodes(cell.childNodes, doc));
    cell.replaceChildren(p);
  }

  body.querySelectorAll("br").forEach((br) => br.replaceWith(doc.createTextNode(" ")));
  return body.innerHTML;
}
