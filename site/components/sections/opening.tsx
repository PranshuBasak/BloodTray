import Image from "next/image";
import { OpeningStage } from "@/components/scene/opening-stage";
import { facts } from "@/lib/facts";

const LINES = [
  "Click the light.",
  `The window is there in ${facts.openSeconds} seconds.`,
  "Everything is on one page.",
];

export function Opening() {
  return (
    <section id="opens" className="scroll-scene relative">
      <div className="scene-pin wide grid items-center gap-x-12 gap-y-8 py-24 lg:grid-cols-[1fr_2.2fr]">
        <div>
          <h2 className="lg:text-[clamp(2.5rem,4vw,4.25rem)]">The light opens into a workshop.</h2>
          <ol className="scene-lines lead mt-8 space-y-2">
            {LINES.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        </div>
        <OpeningStage>
          <Image
            src="/shots/window.webp"
            alt="BloodTray's window with its image tools, among them Remove background, Convert image and Photo palette."
            width={1960}
            height={1320}
            sizes="(min-width: 1024px) 62vw, 92vw"
            className="rounded-xl border"
          />
        </OpeningStage>
      </div>
    </section>
  );
}
