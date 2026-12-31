import type { ReactNode } from "react";
import { Mark } from "@/components/mark";
import { release } from "@/lib/release";
import { creator, site } from "@/lib/site";
import { planned, working } from "@/lib/tools";

const COLUMNS: { title: string; links: [name: string, href: string][] }[] = [
  {
    title: "The app",
    links: [
      ["Download", "/#download"],
      ["All tools", "/#tools"],
      ["What is new", "/changelog"],
      ["Questions", "/#questions"],
      ["Source code", site.source],
      ["Report a problem", site.issues],
    ],
  },
  {
    title: "Behind it",
    links: [
      ["About BloodTray", "/about"],
      ["The creator", "/creator"],
      ["Contact", "/contact"],
      ["QUANT", site.quant],
      ["Blood", site.blood],
    ],
  },
  {
    title: "The small print",
    links: [
      ["Privacy", "/privacy"],
      ["Terms of use", "/terms"],
      ["Cookies", "/cookies"],
      ["Cookie settings", "/cookies#choice"],
      ["Licences and credits", "/licences"],
      ["Accessibility", "/accessibility"],
    ],
  },
  {
    title: "Pranshu Basak",
    links: [
      ["Portfolio", creator.portfolio],
      ["Blog", creator.blog],
      ["GitHub", creator.github],
      ["LinkedIn", creator.linkedin],
      ["X", creator.x],
      ["Email", `mailto:${creator.email}`],
    ],
  },
];

const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} className="text-foreground underline underline-offset-4 hover:text-primary-ink">
    {children}
  </a>
);

export function Footer() {
  return (
    <footer className="relative isolate overflow-hidden border-t">
      <div className="footer-glow absolute inset-0 -z-10" />
      <div className="wide grid gap-x-10 gap-y-14 pt-20 pb-16 lg:grid-cols-[1.3fr_2.7fr]">
        <div>
          <a href="/" className="inline-flex items-center gap-3 text-xl font-semibold">
            <Mark className="light size-8 text-primary" />
            BloodTray
          </a>
          <p className="mt-5 max-w-[20.8em] leading-relaxed text-muted-foreground">
            Small tools behind one icon beside the clock. {working.length} of {working.length + planned.length}{" "}
            planned tools work today. For Windows 10 and 11, free and open source.
          </p>
          {release && <p className="mt-5 text-sm text-muted-foreground">Version {release.version}</p>}
        </div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-12 md:grid-cols-4">
          {COLUMNS.map(({ title, links }) => (
            <div key={title}>
              <h2 className="font-sans text-[0.9375rem] leading-normal font-semibold tracking-normal">{title}</h2>
              <ul className="mt-4 text-[0.9375rem]">
                {links.map(([name, href]) => (
                  <li key={href}>
                    <a href={href} className="inline-block py-1.5 text-muted-foreground transition-colors duration-250 hover:text-primary-ink">
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="wide flex flex-wrap items-baseline justify-between gap-x-10 gap-y-3 border-t py-7 text-sm text-muted-foreground">
        <p className="max-w-[47.7em]">
          Inspired by and rewritten from <Out href={site.quant}>QUANT</Out> by <Out href={site.noqter}>noqter</Out> and its
          contributors, in <Out href={site.blood}>Blood</Out>. MIT licence.
        </p>
        <p>© 2026 {creator.name}</p>
      </div>
      <p aria-hidden="true" className="wordmark font-semibold">
        BloodTray
      </p>
    </footer>
  );
}
