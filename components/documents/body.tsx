import { Fragment } from "react";
import { parseRich, type Inline, type RichBlock } from "@/lib/documents/rich";

/**
 * Contract clauses / 별첨 text (format: lib/documents/rich.ts), rendered as React elements,
 * never HTML strings, so everything the admin or a client typed is escaped.
 * This is the single renderer for the admin preview, the public page, Ctrl+P and the PDF.
 *   heading      → starts a clause block whose heading never splits from its first block
 *   ---pagebreak → ends the current flow; the next part starts on a new printed page
 */
type Clause = { heading: Inline | null; blocks: RichBlock[] };

function segments(body: string): Clause[][] {
  const parts: Clause[][] = [[]];
  let current: Clause = { heading: null, blocks: [] };
  const flush = () => {
    if (current.heading || current.blocks.length) parts[parts.length - 1].push(current);
    current = { heading: null, blocks: [] };
  };
  for (const block of parseRich(body)) {
    if (block.type === "pagebreak") {
      flush();
      parts.push([]);
    } else if (block.type === "heading") {
      flush();
      current = { heading: block.inline, blocks: [] };
    } else current.blocks.push(block);
  }
  flush();
  return parts;
}

/** Kept for callers that only need the clause list (first page flow). */
export function parseBody(body: string) {
  return segments(body).flat();
}

export function InlineText({ inline }: { inline: Inline }) {
  return (
    <>
      {inline.map((r, i) => (r.bold ? <strong key={i}>{r.text}</strong> : <Fragment key={i}>{r.text}</Fragment>))}
    </>
  );
}

function BlockView({ block }: { block: RichBlock }) {
  switch (block.type) {
    case "p":
      return (
        <p>
          <InlineText inline={block.inline} />
        </p>
      );
    case "ul":
      return (
        <ul>
          {block.items.map((item, i) => (
            <li key={i}>
              <InlineText inline={item} />
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol>
          {block.items.map((item, i) => (
            <li key={i}>
              <span className="doc-ol-n">{block.start + i}.</span>
              <span>
                <InlineText inline={item} />
              </span>
            </li>
          ))}
        </ol>
      );
    case "table": {
      const [head, ...rest] = block.header ? block.rows : [null, ...block.rows];
      return (
        <table className="doc-rtable">
          {head && (
            <thead>
              <tr>
                {head.map((cell, i) => (
                  <th key={i} scope="col">
                    <InlineText inline={cell} />
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {(rest as Inline[][]).map((row, r) => (
              <tr key={r}>
                {row.map((cell, i) => (
                  <td key={i}>
                    <InlineText inline={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    default:
      return null;
  }
}

function Flow({ clauses }: { clauses: Clause[] }) {
  return (
    <div className="doc-body">
      {clauses.map((clause, i) => {
        const [first, ...rest] = clause.blocks;
        return (
          <section className="doc-clause" key={i}>
            {/* Heading + first block stay on one page; the rest may flow. */}
            <div className="doc-clause-lead">
              {clause.heading && (
                <h3>
                  <InlineText inline={clause.heading} />
                </h3>
              )}
              {first && <BlockView block={first} />}
            </div>
            {rest.map((block, j) => (
              <BlockView key={j} block={block} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

export function DocumentBody({ body }: { body: string }) {
  const parts = segments(body);
  if (!parts.some((p) => p.length) && parts.length === 1) return null;
  return (
    <>
      {parts.map((clauses, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <div className="doc-page-break" role="separator" aria-label="페이지 나눔">
              <span className="doc-screen-only">페이지 나눔</span>
            </div>
          )}
          {clauses.length > 0 && <Flow clauses={clauses} />}
        </Fragment>
      ))}
    </>
  );
}
