import type { LegalDocumentBlock } from "../../domain/legal-document";

export type LegalDocumentViewState =
  { kind: "loading" } | { kind: "not-published" } | { kind: "failed" } | { kind: "ready"; name: string; effectiveDate: string; blocks: LegalDocumentBlock[] };

export type LegalDocumentViewProps = { title: string; state: LegalDocumentViewState };

const headingTag = (level: 1 | 2 | 3) => (level === 1 ? "h2" : level === 2 ? "h3" : "h4");
const headingClassName = (level: 1 | 2 | 3) => (level === 1 ? "mt-4 text-lg font-bold" : level === 2 ? "mt-4 text-base font-bold" : "mt-2 font-bold");

const renderBlock = (block: LegalDocumentBlock, index: number) => {
  switch (block.kind) {
    case "heading": {
      const Heading = headingTag(block.level);
      return (
        <Heading key={index} className={headingClassName(block.level)}>
          {block.text}
        </Heading>
      );
    }
    case "numberedItem":
      return (
        <p key={index}>
          <span>{block.number}</span> {block.text}
        </p>
      );
    case "paragraph":
      return <p key={index}>{block.text}</p>;
    case "table":
      return (
        <div key={index} className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                {block.header.cells.map((cell) => (
                  <th key={cell.key} scope="col" className="border px-2 py-1 text-left">
                    {cell.text}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.key}>
                  {row.cells.map((cell) => (
                    <td key={cell.key} className="border px-2 py-1">
                      {cell.text}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
};

export function LegalDocumentView({ title, state }: LegalDocumentViewProps) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 text-sm leading-relaxed">
      <h1 className="mb-2 text-xl font-bold">{title}</h1>
      {state.kind === "loading" && <p>読み込み中</p>}
      {state.kind === "not-published" && <p>準備中</p>}
      {state.kind === "failed" && <p role="alert">表示できません。時間をおいて再度お試しください。</p>}
      {state.kind === "ready" && (
        <>
          <p className="mb-4 text-xs">
            {state.name}（施行日 {state.effectiveDate}）
          </p>
          <div className="flex flex-col gap-2">{state.blocks.map(renderBlock)}</div>
        </>
      )}
    </main>
  );
}
