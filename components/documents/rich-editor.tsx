"use client";

import "./rich-editor.css";
import { useEffect, useRef } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { mergeAttributes, Node } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { ListItem } from "@tiptap/extension-list";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { pmToRich, richToPM, type PMNode } from "@/lib/documents/rich";

/**
 * WYSIWYG for contract clauses and 별첨 (Tiptap). The schema is the allow-list: only
 * 조항 제목 (h2), paragraphs, bold, numbered / bulleted lists, simple tables and page
 * breaks exist, so paste can't bring anything the print renderer doesn't understand.
 * Value in/out is the stored light markdown (lib/documents/rich.ts).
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

// One paragraph per list item / table cell: exactly what the markdown can hold.
const FlatListItem = ListItem.extend({ content: "paragraph" });
const FlatCell = TableCell.extend({ content: "paragraph" });
const FlatHeader = TableHeader.extend({ content: "paragraph" });

const extensions = [
  StarterKit.configure({
    heading: { levels: [2] },
    italic: false,
    strike: false,
    code: false,
    codeBlock: false,
    blockquote: false,
    horizontalRule: false,
    hardBreak: false,
    underline: false,
    link: false,
    listItem: false,
  }),
  FlatListItem,
  PageBreak,
  Table.configure({ resizable: false, allowTableNodeSelection: true }),
  TableRow,
  FlatHeader,
  FlatCell,
];

type Props = {
  value: string;
  onChange: (value: string) => void;
  label: string;
  /** Minimum editing height in px. */
  minHeight?: number;
  testId?: string;
};

export function RichEditor({ value, onChange, label, minHeight = 320, testId }: Props) {
  const last = useRef(value);
  const onChangeRef = useRef(onChange);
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
    },
    onUpdate: ({ editor }) => {
      const next = pmToRich(editor.getJSON() as PMNode);
      last.current = next;
      onChangeRef.current(next);
    },
  });

  // Outside changes (템플릿 다시 넣기, preset) replace the content without echoing back.
  useEffect(() => {
    if (!editor || value === last.current) return;
    last.current = value;
    editor.commands.setContent(richToPM(value), { emitUpdate: false });
  }, [editor, value]);

  return (
    <div className="rich-editor" style={{ ["--rich-min" as string]: `${minHeight}px` }}>
      <Toolbar editor={editor} />
      <EditorContent editor={editor} className="rich-surface" />
    </div>
  );
}

/** Insert a break and leave the cursor in the paragraph after it (typing must not replace it). */
function insertPageBreak(editor: Editor) {
  editor.chain().focus().insertContent({ type: "pageBreak" }).run();
  const { state } = editor;
  const sel = state.selection;
  if (!(sel instanceof NodeSelection) || sel.node.type.name !== "pageBreak") return;
  const after = sel.to;
  const next = state.doc.nodeAt(after);
  if (next?.isTextblock) editor.chain().setTextSelection(after + 1).focus().run();
  else editor.chain().insertContentAt(after, { type: "paragraph" }).setTextSelection(after + 1).focus().run();
}

function Toolbar({ editor }: { editor: Editor | null }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            heading: e.isActive("heading"),
            bold: e.isActive("bold"),
            ol: e.isActive("orderedList"),
            ul: e.isActive("bulletList"),
            table: e.isActive("table"),
            undo: e.can().undo(),
            redo: e.can().redo(),
          }
        : null,
  });
  if (!editor) return <div className="rich-toolbar" aria-hidden="true" />;
  // useEditorState only reports after the first transaction; until then read the editor directly.
  const st = state ?? {
    heading: editor.isActive("heading"),
    bold: editor.isActive("bold"),
    ol: editor.isActive("orderedList"),
    ul: editor.isActive("bulletList"),
    table: editor.isActive("table"),
    undo: false,
    redo: false,
  };
  const c = () => editor.chain().focus();
  const btn = (label: string, active: boolean, run: () => void, title?: string, disabled = false) => (
    <button
      type="button"
      className={`rich-btn${active ? " is-active" : ""}`}
      aria-pressed={active}
      title={title ?? label}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      {label}
    </button>
  );
  return (
    <div className="rich-toolbar" role="toolbar" aria-label="서식">
      {btn("조항 제목", st.heading, () => c().toggleHeading({ level: 2 }).run(), "조항 제목 (예: 제1조 (목적))")}
      {btn("굵게", st.bold, () => c().toggleBold().run(), "굵게 (Ctrl+B)")}
      {btn("번호 목록", st.ol, () => c().toggleOrderedList().run())}
      {btn("글머리 목록", st.ul, () => c().toggleBulletList().run())}
      <span className="rich-sep" />
      {btn("표", false, () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), "3×3 표 넣기 (첫 줄 = 머리글)")}
      {st.table && (
        <>
          {btn("+행", false, () => c().addRowAfter().run(), "아래에 행 추가")}
          {btn("+열", false, () => c().addColumnAfter().run(), "오른쪽에 열 추가")}
          {btn("−행", false, () => c().deleteRow().run(), "행 삭제")}
          {btn("−열", false, () => c().deleteColumn().run(), "열 삭제")}
          {btn("표 삭제", false, () => c().deleteTable().run())}
        </>
      )}
      <span className="rich-sep" />
      {btn("페이지 나눔", false, () => insertPageBreak(editor), "여기서 다음 페이지로 넘기기 (인쇄·PDF)")}
      <span className="rich-sep" />
      {btn("↶", false, () => c().undo().run(), "실행 취소 (Ctrl+Z)", !st.undo)}
      {btn("↷", false, () => c().redo().run(), "다시 실행", !st.redo)}
    </div>
  );
}
