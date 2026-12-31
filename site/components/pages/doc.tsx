import type { ReactNode } from "react";

export type Section = { id: string; title: string; body: ReactNode };

/** A page to read: its title, a line about it, its sections, and their names at the side. */
export function Doc({ title, intro, updated, sections }: { title: string; intro: ReactNode; updated?: string; sections: Section[] }) {
  return (
    <main className="wide pt-24 pb-28 md:pt-36">
      <header className="max-w-[60rem]">
        <h1 className="text-[clamp(2.75rem,6.6vw,6rem)] leading-[0.95]">{title}</h1>
        <div className="lead mt-8 max-w-[31.8em] text-foreground/85">{intro}</div>
        {updated && <p className="mt-6 text-sm text-muted-foreground">Last changed on {updated}.</p>}
      </header>
      <div className="mt-20 grid gap-x-16 gap-y-12 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="On this page" className="top-10 self-start max-lg:border-y max-lg:py-5 lg:sticky">
          <ul className="space-y-1 text-[0.9375rem]">
            {sections.map(({ id, title: name }) => (
              <li key={id}>
                <a href={`#${id}`} className="block py-1.5 text-muted-foreground hover:text-primary-ink">
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="doc">
          {sections.map(({ id, title: name, body }) => (
            <section key={id} id={id}>
              <h2>{name}</h2>
              {body}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
