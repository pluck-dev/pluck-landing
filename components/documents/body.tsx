import { Fragment } from "react";

/**
 * Contract clauses in a deliberately tiny markdown subset, rendered as React elements
 * (never HTML strings, so everything the admin or a client typed is escaped):
 *   "## 제1조 (목적)"  → clause heading (starts a clause block that never splits from its first line)
 *   "1. ..."          → numbered paragraph
 *   "- ..."           → bullet
 *   blank line        → paragraph break
 */
type Block =
  | { type: "p"; text: string }
  | { type: "ol"; items: { n: string; text: string }[] }
  | { type: "ul"; items: string[] };

type Clause = { heading: string | null; blocks: Block[] };

export function parseBody(body: string): Clause[] {
  const clauses: Clause[] = [];
  let current: Clause = { heading: null, blocks: [] };
  const push = () => {
    if (current.heading || current.blocks.length) clauses.push(current);
  };
  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line.match(/^#{1,3}\s+(.*)$/);
    if (heading) {
      push();
      current = { heading: heading[1].trim(), blocks: [] };
      continue;
    }
    const last = current.blocks[current.blocks.length - 1];
    const ordered = line.match(/^(\d{1,2})[.)]\s+(.*)$/);
    if (ordered) {
      if (last?.type === "ol") last.items.push({ n: ordered[1], text: ordered[2] });
      else current.blocks.push({ type: "ol", items: [{ n: ordered[1], text: ordered[2] }] });
      continue;
    }
    const bullet = line.match(/^[-*·]\s+(.*)$/);
    if (bullet) {
      if (last?.type === "ul") last.items.push(bullet[1]);
      else current.blocks.push({ type: "ul", items: [bullet[1]] });
      continue;
    }
    current.blocks.push({ type: "p", text: line });
  }
  push();
  return clauses;
}

function BlockView({ block }: { block: Block }) {
  if (block.type === "p") return <p>{block.text}</p>;
  if (block.type === "ul") {
    return (
      <ul>
        {block.items.map((text, i) => (
          <li key={i}>{text}</li>
        ))}
      </ul>
    );
  }
  return (
    <ol>
      {block.items.map((item, i) => (
        <li key={i}>
          <span className="doc-ol-n">{item.n}.</span>
          <span>{item.text}</span>
        </li>
      ))}
    </ol>
  );
}

export function DocumentBody({ body }: { body: string }) {
  const clauses = parseBody(body);
  if (!clauses.length) return null;
  return (
    <div className="doc-body">
      {clauses.map((clause, i) => {
        const [first, ...rest] = clause.blocks;
        return (
          <section className="doc-clause" key={i}>
            {/* Heading + first block stay on one page; the rest may flow. */}
            <div className="doc-clause-lead">
              {clause.heading && <h3>{clause.heading}</h3>}
              {first && <BlockView block={first} />}
            </div>
            {rest.map((block, j) => (
              <Fragment key={j}>
                <BlockView block={block} />
              </Fragment>
            ))}
          </section>
        );
      })}
    </div>
  );
}
