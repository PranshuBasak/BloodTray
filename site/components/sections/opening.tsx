import Image from "next/image";
import { facts } from "@/lib/facts";

export const OPENING_LINES = [
  "Click the light.",
  `The window is there in ${facts.openSeconds} seconds.`,
  "Everything is on one page.",
];

export function Opening() {
  return (
    <section id="opens" className="relative py-24 md:py-36">
      <div className="wide grid items-center gap-12 lg:grid-cols-[1fr_1.7fr]">
        <div>
          <h2>The light opens into a workshop.</h2>
          <ol className="lead mt-8 space-y-2">
            {OPENING_LINES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </div>
        <Image
          src="/shots/window.webp"
          alt="Traylit's window with its image tools, among them Remove background, Convert image and Photo palette."
          width={1960}
          height={1320}
          sizes="(min-width: 1024px) 62vw, 92vw"
          className="rounded-xl border"
        />
      </div>
    </section>
  );
}
