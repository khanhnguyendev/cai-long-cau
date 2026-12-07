/**
 * Plain-text recap → paragraphs. Blank line = new paragraph, "- " lines = bullet list,
 * "## " line = sub-heading. No HTML is ever interpreted (React escapes text).
 */
export function RecapText({ text }: { text: string }) {
  const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="flex flex-col gap-3 leading-relaxed">
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.every((l) => /^[-*•]\s+/.test(l))) {
          return (
            <ul key={i} className="flex list-disc flex-col gap-1 pl-5">
              {lines.map((l, j) => (
                <li key={j}>{l.replace(/^[-*•]\s+/, '')}</li>
              ))}
            </ul>
          );
        }
        if (lines.length === 1 && b.startsWith('## ')) {
          return (
            <h3 key={i} className="pt-3 font-title text-xl">
              {b.slice(3)}
            </h3>
          );
        }
        return (
          <p key={i} className="whitespace-pre-line">
            {b}
          </p>
        );
      })}
    </div>
  );
}
