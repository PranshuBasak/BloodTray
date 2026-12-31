"use client";

import { useId, useState } from "react";
import { PLAIN, table, tone, type Look } from "@/lib/learn/viz/curve";
import { Range, VizButton, VizFrame } from "./frame";

const LOOKS: [string, Look][] = [["Straight", PLAIN], ["Dark corners", { gamma: 145, contrast: 50, brightness: 50, shadows: 60 }], ["Hard", { gamma: 100, contrast: 85, brightness: 50, shadows: 0 }]];

/** Bend the table of the graphics chip and see it work on a picture. */
export function DisplayCurve() {
  const [look, setLook] = useState<Look>(PLAIN);
  const id = useId();
  const levels = table(look);
  const set = (key: keyof Look) => (n: number) => setLook((l) => ({ ...l, [key]: n }));
  const dark = Math.round(tone(look, 40 / 255) * 255);
  return (
    <VizFrame
      title="The table in the graphics chip"
      caption={dark === 40 ? "A straight line: what goes in comes out. Pull at Gamma or Shadows and watch the door on the left." : `A dark gray of 40 is shown as ${dark}. ${levels[0] > 0.02 ? "Black isn't black any more, though." : levels[254] >= 1 ? "The brightest places all look the same now." : "Black and white stay where they are."}`}
      controls={
        <div className="flex w-full flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {LOOKS.map(([name, l]) => (
              <VizButton key={name} onClick={() => setLook(l)}>
                {name}
              </VizButton>
            ))}
          </div>
          <Range label="Gamma" value={look.gamma} shown={(look.gamma / 100).toFixed(2)} min={30} max={280} onChange={set("gamma")} />
          <Range label="Shadows" value={look.shadows} min={-100} max={100} onChange={set("shadows")} />
          <Range label="Contrast" value={look.contrast} min={0} max={100} onChange={set("contrast")} />
          <Range label="Brightness" value={look.brightness} min={0} max={100} onChange={set("brightness")} />
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <svg viewBox="0 0 100 100" className="aspect-square w-full rounded-lg bg-card" role="img" aria-label="The curve: from what goes in to what is shown">
          <path d="M0 100L100 0" stroke="var(--border)" strokeWidth={0.6} />
          <path d={`M${levels.map((v, i) => `${((i / 255) * 100).toFixed(2)} ${(100 - v * 100).toFixed(2)}`).join("L")}`} fill="none" stroke="var(--primary-ink)" strokeWidth={1.6} />
        </svg>
        <svg viewBox="0 0 100 100" className="aspect-square w-full rounded-lg" role="img" aria-label="A dark room as this display shows it">
          <filter id={id} colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues={levels.join(" ")} />
              <feFuncG type="table" tableValues={levels.join(" ")} />
              <feFuncB type="table" tableValues={levels.join(" ")} />
            </feComponentTransfer>
          </filter>
          <g filter={`url(#${id})`}>
            <rect width={100} height={100} fill="#0c0d12" />
            <path d="M0 78L100 70V100H0Z" fill="#15161c" />
            <rect x={12} y={34} width={20} height={43} fill="#1a1713" />
            <circle cx={28} cy={57} r={1.3} fill="#2f2a22" />
            <path d="M42 77V60q5-9 10 0V77Z" fill="#17191f" />
            <circle cx={47} cy={51} r={4.5} fill="#1b1d24" />
            <rect x={64} y={22} width={24} height={24} fill="#c9d4e4" />
            <path d="M64 46L88 46L98 78L70 80Z" fill="#3a4250" />
          </g>
        </svg>
      </div>
    </VizFrame>
  );
}
