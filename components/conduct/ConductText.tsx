/** Texto do código: linha curta sem ponto vira título, "•" vira lista. Sem HTML da organização. */
export function ConductText({ body, contact }: { body: string; contact?: string }) {
  const blocks: ({ kind: "title" | "text"; text: string } | { kind: "list"; items: string[] })[] = [];
  const lines = body.split("\n");
  lines.forEach((raw, i) => {
    const text = raw.trim();
    if (!text) return;
    const item = text.match(/^[•*-]\s+(.*)$/);
    const last = blocks.at(-1);
    if (item) {
      if (last?.kind === "list") last.items.push(item[1]);
      else blocks.push({ kind: "list", items: [item[1]] });
    } else blocks.push({ kind: text.length < 60 && !/[.!?;:]$/.test(text) && !!lines[i + 1]?.trim() ? "title" : "text", text });
  });
  return (
    <div className="max-w-prose space-y-2 text-sm leading-relaxed">
      {blocks.map((b, i) =>
        b.kind === "list" ? (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {b.items.map((t, k) => (
              <li key={k}>{t}</li>
            ))}
          </ul>
        ) : b.kind === "title" ? (
          <p key={i} className="pt-2 font-bold">
            {b.text}
          </p>
        ) : (
          <p key={i}>{b.text}</p>
        ),
      )}
      {contact && (
        <p className="pt-2">
          <b>Para relatar um problema:</b> {contact}
        </p>
      )}
    </div>
  );
}
