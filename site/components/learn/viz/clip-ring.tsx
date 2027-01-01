"use client";

import { useCallback, useState } from "react";
import { GROUP, kept } from "@/lib/learn/viz/ring";
import { cn } from "@/lib/utils";
import { StepControls, VizFrame } from "./frame";

const KEEP = 9;
const TIMES = 24;

/** The seconds that clipping holds in memory while time goes on. */
export function ClipRing() {
  const [now, setNow] = useState(0);
  const go = useCallback((i: number) => setNow(Math.max(0, Math.min(TIMES, i))), []);
  const ring = kept(now, KEEP);
  const first = ring[0]?.at ?? 0;
  return (
    <VizFrame
      title={`The last ${KEEP} seconds`}
      caption={
        now <= KEEP
          ? `Second ${now}. Everything so far is kept. Red seconds begin with a key frame, a picture that needs no other one.`
          : `Second ${now}. What is older than ${KEEP} seconds has gone, a whole group at a time: a video has to begin with a key frame, so ${ring.length} seconds are kept.`
      }
      controls={<StepControls index={now} count={TIMES + 1} onChange={go} interval={500} />}
    >
      <div className="grid grid-cols-12 gap-1.5" aria-hidden>
        {Array.from({ length: TIMES }, (_, at) => {
          const there = at >= first && at < now;
          return (
            <span
              key={at}
              className={cn(
                "grid aspect-square place-items-center rounded-md border text-xs tabular-nums transition-colors duration-250",
                !there ? "border-dashed border-border text-muted-foreground/50" : at % GROUP === 0 ? "border-primary-ink bg-primary text-primary-foreground" : "border-primary-ink/50 bg-primary/25",
              )}
            >
              {at}
            </span>
          );
        })}
      </div>
    </VizFrame>
  );
}
