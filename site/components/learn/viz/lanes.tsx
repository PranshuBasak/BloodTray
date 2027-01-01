"use client";

import { useCallback, useMemo, useState } from "react";
import { LANES, upperSteps } from "@/lib/learn/viz/lanes";
import { cn } from "@/lib/utils";
import { StepControls, VizButton, VizFrame } from "./frame";

const TEXT = "blood in the tray, 103 tools";

/** Upper case letter by letter, and eight letters with one instruction. */
export function Lanes() {
  const [wide, setWide] = useState(false);
  const [index, setIndex] = useState(0);
  const steps = useMemo(() => upperSteps(TEXT, wide ? LANES : 1), [wide]);
  const now = steps[Math.min(index, steps.length - 1)];
  const before = steps[Math.max(0, index - 1)].done;
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(steps.length - 1, i))), [steps]);
  return (
    <VizFrame
      title="One letter at a time, or a whole block"
      caption={
        now.checks === 0
          ? `${TEXT.length} letters are waiting. ${wide ? `Each step takes ${LANES} of them; BloodTray's own steps take 32.` : "Each step takes one."}`
          : `${now.checks} step${now.checks === 1 ? "" : "s"} so far. ${now.done === TEXT.length ? (wide ? `Done after ${now.checks} steps instead of ${TEXT.length}.` : "Done. Now try it with a block.") : ""}`
      }
      controls={
        <div className="flex w-full flex-col gap-2.5">
          <div className="flex flex-wrap gap-2">
            <VizButton active={!wide} aria-pressed={!wide} onClick={() => (setWide(false), setIndex(0))}>
              One by one
            </VizButton>
            <VizButton active={wide} aria-pressed={wide} onClick={() => (setWide(true), setIndex(0))}>
              {LANES} at once
            </VizButton>
          </div>
          <StepControls index={index} count={steps.length} onChange={go} interval={wide ? 900 : 260} />
        </div>
      }
    >
      <p className="sr-only">{now.text}</p>
      <div aria-hidden className="grid grid-cols-[repeat(8,minmax(0,1fr))] gap-1.5 sm:gap-2">
        {[...now.text].map((letter, i) => {
          const active = i >= before && i < now.done;
          return (
            <span
              key={i}
              className={cn(
                "grid aspect-square max-h-14 w-full place-items-center rounded-md border font-mono text-sm transition-colors duration-150",
                active ? "border-primary-ink bg-primary text-primary-foreground" : i < now.done ? "border-border bg-muted" : "border-border bg-card text-muted-foreground",
              )}
            >
              {letter}
            </span>
          );
        })}
      </div>
    </VizFrame>
  );
}
