import type { ReactNode } from "react";

// Tiny markdown-lite renderer: paragraphs, "### " headings, "- " bullet lists, **bold**, bare links.
// Organisers type event descriptions in plain text; this keeps them readable without an editor.

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) out.push(<strong key={`${key}-${i++}`}>{tok.slice(2, -2)}</strong>);
    else out.push(<a key={`${key}-${i++}`} href={tok} target="_blank" rel="noreferrer" className="accent underline underline-offset-2 break-all">{tok.replace(/^https?:\/\//, "")}</a>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function RichText({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className="prose-th">
      {blocks.map((b, bi) => {
        const lines = b.split("\n").filter((l) => l.trim());
        if (!lines.length) return null;
        if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
          return <ul key={bi}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*[-•*]\s+/, ""), `${bi}-${li}`)}</li>)}</ul>;
        }
        if (lines[0].startsWith("### ")) {
          return (
            <div key={bi}>
              <h3>{lines[0].slice(4)}</h3>
              {lines.length > 1 && <p>{lines.slice(1).map((l, li) => <span key={li}>{inline(l, `${bi}-${li}`)}{li < lines.length - 2 && <br />}</span>)}</p>}
            </div>
          );
        }
        return <p key={bi}>{lines.map((l, li) => <span key={li}>{inline(l, `${bi}-${li}`)}{li < lines.length - 1 && <br />}</span>)}</p>;
      })}
    </div>
  );
}
