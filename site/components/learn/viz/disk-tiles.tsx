"use client";

import { useMemo, useState } from "react";
import { shareOut } from "@/lib/learn/viz/tiles";
import { Range, StepControls, VizFrame } from "./frame";

const NAMES = ["Games", "Videos", "Photos", "Windows", "Music", "Mail", "Notes"];
const COLORS = ["#8f3b3f", "#5b4a8a", "#2f6f5e", "#3a5f94", "#8a6a2f", "#7a3f74", "#4f7a3a"];
const W = 420;
const H = 240;

/** The disk map's way of cutting, step by step, with sizes that the learner sets. */
export function DiskTiles() {
  const [first, setFirst] = useState(60);
  const [second, setSecond] = useState(38);
  const [index, setIndex] = useState(0);
  const sizes = useMemo(() => [first, second, 26, 14, 9, 7, 3], [first, second]);
  const entries = useMemo(() => sizes.map((size, i) => ({ size, name: NAMES[i], color: COLORS[i] })).sort((a, b) => b.size - a.size), [sizes]);
  const { spots, cuts } = useMemo(() => shareOut(entries.map((e) => e.size), { x: 0, y: 0, w: W, h: H }), [entries]);
  const count = cuts.length + 1;
  const at = Math.min(index, count - 1);
  // After `at` cuts: whatever is still waiting to be cut, and the places that are final.
  const open = cuts.slice(at);
  const waiting = open.filter((c) => !open.some((o) => o !== c && o.from <= c.from && o.to >= c.to));
  const sum = sizes.reduce((a, b) => a + b);
  const names = (c: { from: number; to: number }) => entries.slice(c.from, c.to).map((e) => e.name);
  return (
    <VizFrame
      title="Cutting the map"
      caption={at === count - 1 ? `Done after ${cuts.length} cuts. ${entries[0].name} has ${Math.round((entries[0].size / sum) * 100)} % of the size and of the area.` : `Next, ${names(cuts[at]).join(", ")} ${cuts[at].at.h > cuts[at].at.w ? "is cut across, as it is higher than wide" : "is cut upright, as it is wider than high"}, where half of its size is behind.`}
      controls={
        <div className="flex w-full flex-col gap-2">
          <Range label="Games" value={first} shown={`${first} GB`} min={1} max={150} onChange={setFirst} />
          <Range label="Videos" value={second} shown={`${second} GB`} min={1} max={150} onChange={setSecond} />
          <StepControls index={at} count={count} onChange={(i) => setIndex(Math.max(0, Math.min(count - 1, i)))} interval={900} />
        </div>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg" role="img" aria-label={entries.map((e) => `${e.name} ${e.size} GB`).join(", ")}>
        {spots.map((s, i) => s && !waiting.some((c) => c.from <= i && i < c.to) && <Tile key={entries[i].name} at={s} color={entries[i].color} text={entries[i].name} />)}
        {waiting.map((c) => (
          <Tile key={`${c.from}-${c.to}`} at={c.at} color="var(--muted)" text={names(c).join(" + ")} />
        ))}
      </svg>
    </VizFrame>
  );
}

function Tile({ at, color, text }: { at: { x: number; y: number; w: number; h: number }; color: string; text: string }) {
  return (
    <g>
      <rect x={at.x + 1} y={at.y + 1} width={Math.max(0, at.w - 2)} height={Math.max(0, at.h - 2)} rx={3} fill={color} />
      {at.w > text.length * 6.6 + 10 && at.h > 18 && (
        <text x={at.x + 8} y={at.y + 18} fontSize={12} fill="var(--foreground)">
          {text}
        </text>
      )}
    </g>
  );
}
