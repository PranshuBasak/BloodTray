"use client";

import { useId, useMemo, useState } from "react";
import { schedule } from "@/lib/learn/viz/strips";
import { VizFrame } from "./frame";

const STRIPS = 36;
const alone = schedule(STRIPS, 1).end;

/** The strips of a PNG and the threads that pack them. */
export function Strips() {
  const [threads, setThreads] = useState(1);
  const id = useId();
  const { pieces, end } = useMemo(() => schedule(STRIPS, threads), [threads]);
  const height = threads * 22;
  return (
    <VizFrame
      title="Packing a PNG in strips"
      caption={
        threads === 1
          ? `One thread packs all ${STRIPS} strips, one after the other. The whole width of the drawing is the time that takes.`
          : `${threads} threads take ${Math.round((end / alone) * 100)} % of that time. Whoever is done takes the next strip, so nobody waits for the slowest one until the very end.`
      }
      controls={
        <label htmlFor={id} className="flex w-full items-center gap-4 text-sm">
          <span className="w-24 shrink-0 tabular-nums">
            {threads} thread{threads === 1 ? "" : "s"}
          </span>
          <input id={id} type="range" min={1} max={12} value={threads} onChange={(e) => setThreads(Number(e.target.value))} className="h-6 w-full cursor-ew-resize" />
        </label>
      }
    >
      <svg viewBox={`0 0 ${alone} ${12 * 22}`} preserveAspectRatio="none" className="h-52 w-full" role="img" aria-label={`${STRIPS} strips on ${threads} threads`}>
        {pieces.map((p) => (
          <rect key={p.strip} x={p.from + 0.6} y={p.thread * 22 + 2} width={p.to - p.from - 1.2} height={18} rx={1.5} fill={p.strip % 2 ? "var(--primary)" : "var(--primary-ink)"} opacity={0.9} />
        ))}
        <line x1={end} x2={end} y1={0} y2={Math.max(height, 22)} stroke="var(--foreground)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
    </VizFrame>
  );
}
