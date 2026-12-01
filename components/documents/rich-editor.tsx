"use client";

import "./rich-editor.css";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { Extension, Mark, mergeAttributes, Node } from "@tiptap/core";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PMDocNode } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import { ListItem } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Redo2,
  Search,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { LIST_MAX_DEPTH, pmToRich, renumberArticles, richToPM, type PMNode } from "@/lib/documents/rich";
import { cleanPastedHTML } from "./rich-paste";

/**
 * WYSIWYG for contract clauses and 별첨 (Tiptap). The schema is the allow-list: only what
 * lib/documents/rich.ts can store exists here (조항 제목, paragraphs with left/center/right,
 * bold / italic / underline / highlight, numbered & bulleted lists 3 levels deep, simple
 * tables, 구분선, page breaks), so paste can't bring anything the print renderer doesn't know.
 * Value in/out is the stored light markdown.
 */

const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  parseHTML() {
    return [{ tag: "div[data-page-break]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-page-break": "", class: "rich-page-break" }), ["span", {}, "페이지 나눔"]];
  },
});

/** ==형광펜==. Pasted background colours (Google Docs, Word) count as highlight too. */
const Highlight = Mark.create({
  name: "highlight",
  parseHTML() {
    return [
      { tag: "mark" },
      {
        style: "background-color",
        getAttrs: (value) => {
          const v = String(value).replace(/\s+/g, "").toLowerCase();
          if (!v || /^(transparent|none|initial|inherit|white|#fff|#ffffff|rgb\(255,255,255\)|rgba\(.*,0\))$/.test(v)) return false;
          return null;
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["mark", mergeAttributes(HTMLAttributes), 0];
  },
  addKeyboardShortcuts() {
    return { "Mod-Shift-h": () => this.editor.commands.toggleMark(this.name) };
  },
});

type Align = "center" | "right" | null;

/** text-align on top-level paragraphs and 조항 제목 ("-> text" / "-> text <-" in storage). */
const TextAlign = Extension.create({
  name: "textAlign",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              const a = (el.style.textAlign || el.getAttribute("align") || "").toLowerCase();
              return a === "center" || a === "right" ? a : null;
            },
            renderHTML: (attrs: Record<string, unknown>) =>
              attrs.textAlign ? { style: `text-align: ${String(attrs.textAlign)}` } : {},
          },
        },
      },
    ];
  },
});

/** 1. → 가. → 1): Tab / Shift-Tab change the level, at most 3 levels. */
const FlatListItem = ListItem.extend({
  content: "paragraph list*",
  addKeyboardShortcuts() {
    return {
      Enter: () => this.editor.commands.splitListItem(this.name),
      Tab: () => {
        const depth = listDepth(this.editor);
        if (!depth) return false;
        if (depth < LIST_MAX_DEPTH) this.editor.commands.sinkListItem(this.name);
        return true; // stay in the editor even when the item can't go deeper
      },
      "Shift-Tab": () => {
        if (!listDepth(this.editor)) return false;
        this.editor.commands.liftListItem(this.name);
        return true;
      },
    };
  },
});
const FlatCell = TableCell.extend({ content: "paragraph" });
const FlatHeader = TableHeader.extend({ content: "paragraph" });

type Range = { from: number; to: number };
const searchKey = new PluginKey<DecorationSet>("rich-search");

/** Paints 찾기 matches (the current one stronger) without moving focus out of the find box. */
const SearchHighlight = Extension.create({
  name: "richSearch",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: searchKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, old) {
            const meta = tr.getMeta(searchKey) as { matches: Range[]; current: number } | undefined;
            if (meta) {
              return DecorationSet.create(
                tr.doc,
                meta.matches.map((m, i) =>
                  Decoration.inline(m.from, m.to, { class: i === meta.current ? "rich-hit is-current" : "rich-hit" }),
                ),
              );
            }
            return old.map(tr.mapping, tr.doc);
          },
        },
        props: {
          decorations(state) {
            return searchKey.getState(state);
          },
        },
      }),
    ];
  },
});

const extensions = [
  StarterKit.configure({
    heading: { levels: [2] },
    strike: false,
    code: false,
    codeBlock: false,
    blockquote: false,
    hardBreak: false,
    link: false,
    listItem: false,
  }),
  Highlight,
  TextAlign,
  FlatListItem,
  PageBreak,
  Table.configure({ resizable: false, allowTableNodeSelection: true }),
  TableRow,
  FlatHeader,
  FlatCell,
  SearchHighlight,
];

function listDepth(editor: Editor) {
  const { $from } = editor.state.selection;
  let depth = 0;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === "listItem") depth++;
  return depth;
}

function findMatches(doc: PMDocNode, query: string): Range[] {
  const out: Range[] = [];
  if (!query) return out;
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    // Text blocks hold only text here (no hard breaks / atoms), so offsets map 1:1 to positions.
    const text = node.textContent;
    for (let i = text.indexOf(query); i !== -1; i = text.indexOf(query, i + query.length)) {
      out.push({ from: pos + 1 + i, to: pos + 1 + i + query.length });
      if (out.length >= 500) return false;
    }
    return false;
  });
  return out;
}

export type RichVariable = { label: string; value: string };

type Props = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  /** Minimum editing height in px. */
  minHeight?: number;
  testId?: string;
  /** "변수 넣기" menu: inserts the value as plain text where the cursor is. */
  variables?: RichVariable[];
  /** Contract bodies: 조 번호 다시 매기기 + 조항 count. */
  articles?: boolean;
};

export function RichEditor({ value, onChange, label, minHeight = 320, testId, variables, articles = false }: Props) {
  const last = useRef(value);
  const onChangeRef = useRef(onChange);
  const [full, setFull] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    extensions,
    content: richToPM(value),
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "rich-content",
        "aria-label": label,
        role: "textbox",
        "aria-multiline": "true",
        ...(testId ? { "data-testid": testId } : {}),
      },
      transformPastedHTML: cleanPastedHTML,
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "f") {
          event.preventDefault();
          setFindOpen(true);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor }) => {
      const next = pmToRich(editor.getJSON() as PMNode);
      last.current = next;
      onChangeRef.current(next);
    },
  });

  // Outside changes (템플릿 넣기, preset) replace the content without echoing back.
  useEffect(() => {
    if (!editor || value === last.current) return;
    last.current = value;
    editor.commands.setContent(richToPM(value), { emitUpdate: false });
  }, [editor, value]);

  // Full screen: lock the page behind, Esc leaves.
  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setFull(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey, true);
    };
  }, [full]);

  return (
    <div
      className={`rich-editor${full ? " is-full" : ""}`}
      style={{ ["--rich-min" as string]: `${minHeight}px` }}
      role={full ? "dialog" : undefined}
      aria-modal={full ? true : undefined}
      aria-label={full ? `${label} 전체 화면` : undefined}
    >
      <Toolbar
        editor={editor}
        variables={variables}
        articles={articles}
        full={full}
        onFull={() => setFull((v) => !v)}
        findOpen={findOpen}
        onFind={() => setFindOpen((v) => !v)}
      />
      {findOpen && editor && <FindBar editor={editor} onClose={() => setFindOpen(false)} />}
      <EditorContent editor={editor} className="rich-surface" />
      <StatusBar editor={editor} articles={articles} />
    </div>
  );
}

/** Insert a break and leave the cursor in the paragraph after it (typing must not replace it). */
function insertAtom(editor: Editor, type: "pageBreak" | "horizontalRule") {
  editor.chain().focus().insertContent({ type }).run();
  const { state } = editor;
  const sel = state.selection;
  if (sel instanceof NodeSelection && sel.node.type.name === type) {
    const after = sel.to;
    const next = state.doc.nodeAt(after);
    if (next?.isTextblock) editor.chain().setTextSelection(after + 1).focus().run();
    else editor.chain().insertContentAt(after, { type: "paragraph" }).setTextSelection(after + 1).focus().run();
  }
}

function snapshot(e: Editor) {
  const { $from } = e.state.selection;
  const top = $from.depth >= 1 ? $from.node(1) : null;
  const inList = listDepth(e);
  return {
    heading: e.isActive("heading"),
    bold: e.isActive("bold"),
    italic: e.isActive("italic"),
    underline: e.isActive("underline"),
    highlight: e.isActive("highlight"),
    ol: e.isActive("orderedList"),
    ul: e.isActive("bulletList"),
    inList,
    table: e.isActive("table"),
    headerRow: e.isActive("tableHeader"),
    // Only top-level paragraphs / 조항 제목 can be aligned (that's all the storage keeps).
    canAlign: Boolean(top && (top.type.name === "paragraph" || top.type.name === "heading") && $from.depth === 1),
    align: ((top?.attrs.textAlign as Align) ?? null) as Align,
    cols: e.isActive("table") ? tableCols(e) : 0,
    undo: e.can().undo(),
    redo: e.can().redo(),
  };
}

function tableCols(e: Editor) {
  const { $from } = e.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d);
    if (n.type.name === "table") return n.firstChild?.childCount ?? 0;
  }
  return 0;
}

function Toolbar({
  editor,
  variables,
  articles,
  full,
  onFull,
  findOpen,
  onFind,
}: {
  editor: Editor | null;
  variables?: RichVariable[];
  articles: boolean;
  full: boolean;
  onFull: () => void;
  findOpen: boolean;
  onFind: () => void;
}) {
  const state = useEditorState({ editor, selector: ({ editor: e }) => (e ? snapshot(e) : null) });
  if (!editor) return <div className="rich-toolbar" aria-hidden="true" />;
  // useEditorState only reports after the first transaction; until then read the editor directly.
  const st = state ?? { ...snapshot(editor), undo: false, redo: false };
  const c = () => editor.chain().focus();
  const btn = (
    name: string,
    content: ReactNode,
    active: boolean,
    run: () => void,
    opts: { title?: string; disabled?: boolean; text?: boolean } = {},
  ) => (
    <button
      type="button"
      className={`rich-btn${active ? " is-active" : ""}${opts.text ? " is-text" : ""}`}
      aria-pressed={active}
      aria-label={opts.text ? undefined : name}
      title={opts.title ?? name}
      disabled={opts.disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      {content}
    </button>
  );
  const icon = (I: typeof Bold) => <I size={16} strokeWidth={2.2} aria-hidden="true" />;
  const align = (a: Align) =>
    c().updateAttributes("paragraph", { textAlign: a }).updateAttributes("heading", { textAlign: a }).run();

  const renumber = () => {
    const src = pmToRich(editor.getJSON() as PMNode);
    const { text, changed, total } = renumberArticles(src);
    if (!total) {
      window.alert("‘제N조’로 시작하는 조항 제목이 없어요.");
      return;
    }
    if (!changed) {
      window.alert(`조항 ${total}개 번호가 이미 순서대로예요.`);
      return;
    }
    if (!window.confirm(`조항 ${total}개 중 ${changed}개의 번호가 바뀌어요. 본문 안의 ‘제N조’ 참조도 같이 고칠까요? (법령 조문은 그대로 둬요)`)) return;
    editor.chain().focus().setContent(richToPM(text)).run();
  };

  return (
    <div className="rich-toolbar" role="toolbar" aria-label="서식">
      <div className="rich-group">
        {btn("조항 제목", "조항 제목", st.heading, () => c().toggleHeading({ level: 2 }).run(), {
          title: "조항 제목 (예: 제1조 (목적))",
          text: true,
        })}
      </div>
      <div className="rich-group">
        {btn("굵게", icon(Bold), st.bold, () => c().toggleBold().run(), { title: "굵게 (Ctrl+B)" })}
        {btn("기울임", icon(Italic), st.italic, () => c().toggleItalic().run(), { title: "기울임 (Ctrl+I)" })}
        {btn("밑줄", icon(Underline), st.underline, () => c().toggleUnderline().run(), { title: "밑줄 (Ctrl+U)" })}
        {btn("형광펜", icon(Highlighter), st.highlight, () => c().toggleMark("highlight").run(), {
          title: "형광펜 강조 (Ctrl+Shift+H)",
        })}
      </div>
      <div className="rich-group">
        {btn("왼쪽 정렬", icon(AlignLeft), st.canAlign && !st.align, () => align(null), { disabled: !st.canAlign })}
        {btn("가운데 정렬", icon(AlignCenter), st.align === "center", () => align("center"), { disabled: !st.canAlign })}
        {btn("오른쪽 정렬", icon(AlignRight), st.align === "right", () => align("right"), { disabled: !st.canAlign })}
      </div>
      <div className="rich-group">
        {btn("번호 목록", icon(ListOrdered), st.ol, () => c().toggleOrderedList().run(), { title: "번호 목록 (Ctrl+Shift+7)" })}
        {btn("글머리 목록", icon(List), st.ul, () => c().toggleBulletList().run(), { title: "글머리 목록 (Ctrl+Shift+8)" })}
        {btn("들여쓰기", icon(IndentIncrease), false, () => c().sinkListItem("listItem").run(), {
          title: "하위 항목으로 (Tab) · 1. → 가. → 1)",
          disabled: !st.inList || st.inList >= LIST_MAX_DEPTH,
        })}
        {btn("내어쓰기", icon(IndentDecrease), false, () => c().liftListItem("listItem").run(), {
          title: "상위 항목으로 (Shift+Tab)",
          disabled: !st.inList,
        })}
      </div>
      <div className="rich-group">
        {btn("표", "표", false, () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), {
          title: "3×3 표 넣기 (첫 줄 = 머리글)",
          text: true,
          disabled: st.table,
        })}
        {st.table && (
          <>
            {btn("+행", "+행", false, () => c().addRowAfter().run(), { title: "아래에 행 추가", text: true })}
            {btn("+열", "+열", false, () => c().addColumnAfter().run(), {
              title: "오른쪽에 열 추가 (최대 8열)",
              text: true,
              disabled: st.cols >= 8,
            })}
            {btn("−행", "−행", false, () => c().deleteRow().run(), { title: "행 삭제", text: true })}
            {btn("−열", "−열", false, () => c().deleteColumn().run(), { title: "열 삭제", text: true })}
            {btn("머리글 행", "머리글 행", st.headerRow, () => c().toggleHeaderRow().run(), {
              title: "첫 줄을 머리글로 / 일반 행으로",
              text: true,
            })}
            {btn("표 삭제", "표 삭제", false, () => c().deleteTable().run(), { text: true })}
          </>
        )}
      </div>
      <div className="rich-group">
        {btn("구분선", "구분선", false, () => insertAtom(editor, "horizontalRule"), { title: "가로 구분선", text: true })}
        {btn("페이지 나눔", "페이지 나눔", false, () => insertAtom(editor, "pageBreak"), {
          title: "여기서 다음 페이지로 넘기기 (인쇄·PDF)",
          text: true,
        })}
      </div>
      {(articles || (variables && variables.length > 0)) && (
        <div className="rich-group">
          {articles &&
            btn("조 번호 다시 매기기", "조 번호 정리", false, renumber, {
              title: "‘## 제N조’ 제목을 1부터 순서대로 다시 매기고, 본문의 ‘제N조’ 참조도 같이 고쳐요",
            })}
          {variables && variables.length > 0 && (
            <select
              className="rich-select"
              aria-label="변수 넣기"
              title="지금 입력된 값을 커서 위치에 글자로 넣어요"
              value=""
              onChange={(e) => {
                const v = variables[Number(e.target.value)];
                e.target.value = "";
                if (v?.value) editor.chain().focus().insertContent({ type: "text", text: v.value }).run();
              }}
            >
              <option value="">변수 넣기</option>
              {variables.map((v, i) => (
                <option key={v.label} value={i} disabled={!v.value}>
                  {v.label}
                  {v.value ? ` · ${v.value.length > 24 ? `${v.value.slice(0, 24)}…` : v.value}` : " (비어 있음)"}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      <div className="rich-group rich-group-end">
        {btn("찾기·바꾸기", icon(Search), findOpen, onFind, { title: "찾기·바꾸기 (Ctrl+F)" })}
        {btn("실행 취소", icon(Undo2), false, () => c().undo().run(), { title: "실행 취소 (Ctrl+Z)", disabled: !st.undo })}
        {btn("다시 실행", icon(Redo2), false, () => c().redo().run(), { title: "다시 실행 (Ctrl+Shift+Z)", disabled: !st.redo })}
        {btn(full ? "전체 화면 닫기" : "전체 화면", icon(full ? Minimize2 : Maximize2), full, onFull, {
          title: full ? "전체 화면 닫기 (Esc)" : "전체 화면으로 편집",
        })}
      </div>
    </div>
  );
}

function FindBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [current, setCurrent] = useState(0);
  const [doc, setDoc] = useState(() => editor.state.doc);
  const findRef = useRef<HTMLInputElement>(null);

  const paint = useCallback(
    (matches: Range[], index: number) => {
      if (editor.isDestroyed) return;
      const tr = editor.state.tr.setMeta(searchKey, { matches, current: index });
      tr.setMeta("addToHistory", false);
      editor.view.dispatch(tr);
    },
    [editor],
  );

  useEffect(() => {
    findRef.current?.focus();
    const onUpdate = () => setDoc(editor.state.doc);
    editor.on("update", onUpdate);
    return () => {
      editor.off("update", onUpdate);
    };
  }, [editor]);

  // Recounted on every query change and every edit while the bar is open.
  const matches = useMemo(() => findMatches(doc, query), [doc, query]);
  const index = matches.length ? Math.min(current, matches.length - 1) : 0;
  const count = matches.length;

  useEffect(() => {
    paint(matches, index);
  }, [matches, index, paint]);
  // Closing clears the marks.
  useEffect(() => () => paint([], 0), [paint]);

  const go = (delta: number) => {
    if (!count) return;
    const i = (index + delta + count) % count;
    setCurrent(i);
    const dom = editor.view.domAtPos(matches[i].from).node;
    (dom instanceof HTMLElement ? dom : dom.parentElement)?.scrollIntoView({ block: "center" });
  };

  const replaceOne = () => {
    const m = matches[index];
    if (m) editor.view.dispatch(editor.state.tr.insertText(replacement, m.from, m.to));
  };

  const replaceAll = () => {
    if (!count) return;
    const tr = editor.state.tr;
    for (let k = count - 1; k >= 0; k--) tr.insertText(replacement, matches[k].from, matches[k].to);
    editor.view.dispatch(tr);
    setCurrent(0);
  };



  return (
    <div className="rich-find" role="search" aria-label="찾기·바꾸기">
      <input
        ref={findRef}
        className="rich-find-input"
        placeholder="찾을 말"
        aria-label="찾을 말"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setCurrent(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            go(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
      />
      <span className="rich-find-count" aria-live="polite">
        {query ? (count ? `${index + 1}/${count}` : "0건") : ""}
      </span>
      <button type="button" className="rich-btn is-text" onClick={() => go(-1)} disabled={!count} aria-label="이전 찾기">
        이전
      </button>
      <button type="button" className="rich-btn is-text" onClick={() => go(1)} disabled={!count} aria-label="다음 찾기">
        다음
      </button>
      <input
        className="rich-find-input"
        placeholder="바꿀 말"
        aria-label="바꿀 말"
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            replaceOne();
          }
        }}
      />
      <button type="button" className="rich-btn is-text" onClick={replaceOne} disabled={!count}>
        바꾸기
      </button>
      <button type="button" className="rich-btn is-text" onClick={replaceAll} disabled={!count}>
        모두 바꾸기
      </button>
      <button type="button" className="rich-btn" onClick={onClose} aria-label="찾기 닫기" title="닫기 (Esc)">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function docStats(e: Editor) {
  let headings = 0;
  e.state.doc.forEach((n) => {
    if (n.type.name === "heading") headings++;
  });
  return { chars: e.state.doc.textContent.length, headings };
}

function StatusBar({ editor, articles }: { editor: Editor | null; articles: boolean }) {
  const stats = useEditorState({ editor, selector: ({ editor: e }) => (e ? docStats(e) : null) });
  if (!editor) return null;
  const s = stats ?? docStats(editor);
  return (
    <div className="rich-status" aria-live="off">
      <span>{s.chars.toLocaleString("ko-KR")}자</span>
      {articles && <span>조항 {s.headings}개</span>}
      <span className="rich-status-hint">Tab 하위 항목 · Ctrl+F 찾기</span>
    </div>
  );
}
