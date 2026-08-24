export function Markdown({ source }: { source: string }) {
  const blocks = source.replace(/\r\n/g, "\n").split(/\n\n/);
  return (
    <div className="space-y-3 text-sm leading-7 text-ink">
      {blocks.map((block, i) => {
        if (block.startsWith("```")) {
          const body = block.replace(/```[a-z]*\n?/, "").replace(/```$/, "");
          return (
            <pre
              key={i}
              className="overflow-x-auto rounded-2xl bg-ink px-4 py-3 font-mono text-[12px] leading-6 text-paper"
            >
              {body}
            </pre>
          );
        }
        if (block.startsWith("# ")) {
          return (
            <h3 key={i} className="font-display text-2xl">
              {block.slice(2)}
            </h3>
          );
        }
        if (block.startsWith("## ")) {
          return (
            <h4 key={i} className="font-display text-xl">
              {block.slice(3)}
            </h4>
          );
        }
        if (block.startsWith("---")) return null;
        const lines = block.split("\n");
        if (lines.every((l) => l.startsWith("- ") || l.startsWith("* "))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => (
                <li key={j}>{l.replace(/^[-*] /, "")}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap text-ink-soft">
            {block}
          </p>
        );
      })}
    </div>
  );
}
