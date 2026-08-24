import type { LegalDocData } from "@/lib/legal";

export function LegalArticle({ doc }: { doc: LegalDocData }) {
  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="font-display text-4xl">{doc.title}</h1>
      <p className="mt-2 text-sm text-ink-soft">生效日期：{doc.updated}</p>
      <p className="mt-6 text-sm leading-7">{doc.intro}</p>
      <div className="mt-10 space-y-8">
        {doc.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-display text-2xl">{section.heading}</h2>
            {section.paragraphs.map((p, i) => (
              <p key={`${section.heading}-${i}`} className="mt-3 text-sm leading-7">
                {p}
              </p>
            ))}
            {section.bullets ? (
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-7">
                {section.bullets.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>
    </article>
  );
}
