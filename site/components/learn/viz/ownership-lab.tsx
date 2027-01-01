"use client";

import { useCallback, useState } from "react";
import { CALLS, moments, type Holder, type Way } from "@/lib/learn/viz/ownership";
import { cn } from "@/lib/utils";
import { StepControls, VizButton, VizFrame } from "./frame";

const WAYS: [Way, string][] = [
  ["borrow", "Lend it"],
  ["mut", "Lend it to be changed"],
  ["move", "Give it away"],
];
const NAMES: Record<Exclude<Holder, "nobody">, string> = { caller: "The caller", function: "The function" };

/** Who owns a list, and who may change it, while it is handed to a function. */
export function OwnershipLab() {
  const [way, setWay] = useState<Way>("borrow");
  const [index, setIndex] = useState(0);
  const all = moments(way);
  const now = all[index];
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(2, i))), []);
  return (
    <VizFrame
      title="Three ways to hand over a list"
      caption={now.says}
      controls={
        <div className="flex w-full flex-col gap-2.5">
          <div className="flex flex-wrap gap-2">
            {WAYS.map(([id, name]) => (
              <VizButton key={id} active={way === id} aria-pressed={way === id} onClick={() => (setWay(id), setIndex(0))}>
                {name}
              </VizButton>
            ))}
          </div>
          <StepControls index={index} count={3} onChange={go} interval={3200} />
        </div>
      }
    >
      <pre className="overflow-x-auto pb-4 font-mono text-[0.78rem] leading-relaxed text-muted-foreground">
        <code>
          {CALLS[way].signature}
          {"\n"}
          <span className="text-foreground">{CALLS[way].call}</span>
        </code>
      </pre>
      <div className="grid grid-cols-2 gap-3">
        {(["caller", "function"] as const).map((who) => (
          <div key={who} className={cn("min-h-[8.5rem] rounded-lg border p-3", now.owner === who ? "border-primary-ink" : "border-border")}>
            <p className="text-sm font-semibold">{NAMES[who]}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {now.owner === who ? "owns the list" : "doesn’t own it"}
              {now.writer === who ? ", may change it" : ""}
            </p>
            {now.owner === who && (
              <p className="mt-3 rounded-md bg-primary/25 px-2.5 py-2 font-mono text-xs break-words">[&quot;Linus&quot;, &quot;Grace&quot;{way === "mut" && index === 2 ? ", “Ada”" : ""}]</p>
            )}
          </div>
        ))}
      </div>
    </VizFrame>
  );
}
