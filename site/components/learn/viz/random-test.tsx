"use client";

import { useCallback, useMemo, useState } from "react";
import { search, shrink, tidyRight, tidyWrong } from "@/lib/learn/viz/shrink";
import { cn } from "@/lib/utils";
import { Choice, StepControls, VizButton, VizFrame } from "./frame";

const dots = (text: string) => text.replaceAll(" ", "·");

/** Let random texts find a mistake, then watch the failure shrink. */
export function RandomTest() {
  const [which, setWhich] = useState<"wrong" | "right">("wrong");
  const [from, setFrom] = useState(0);
  const [index, setIndex] = useState(0);
  const tidy = which === "wrong" ? tidyWrong : tidyRight;
  const runs = useMemo(() => search(tidy, 200, from), [tidy, from]);
  const broken = runs.at(-1)!.ok ? null : runs.at(-1)!;
  const steps = useMemo(() => (broken ? shrink(tidy, broken.text) : []), [tidy, broken]);
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(steps.length - 1, i))), [steps]);
  const at = Math.min(index, Math.max(0, steps.length - 1));
  return (
    <VizFrame
      title="Two spaces side by side must never be left"
      caption={
        !broken
          ? `${runs.length} random texts, and the rule holds for all of them. That isn't a proof, but it is far more than you would have typed.`
          : at === steps.length - 1
            ? "This is all that is needed: three spaces. Of three, the function makes two. Now the mistake is easy to see."
            : `Text number ${broken.seed} fails, after ${runs.length - 1} that were fine. Blood leaves out one letter after the other, as long as it still fails.`
      }
      controls={
        <div className="flex w-full flex-col gap-2.5">
          <div className="flex flex-wrap gap-2">
            <Choice label="Function" value={which} options={[["wrong", 'replace("  ", " ")'], ["right", "Any number of spaces"]]} onChange={(w) => (setWhich(w), setIndex(0))} />
            <VizButton onClick={() => (setFrom((f) => f + 200), setIndex(0))}>Other random texts</VizButton>
          </div>
          {broken && <StepControls index={at} count={steps.length} onChange={go} interval={500} />}
        </div>
      }
    >
      <ul className="max-h-40 space-y-1 overflow-y-auto font-mono text-xs" aria-label="Texts that were tried" tabIndex={0}>
        {runs.slice(-6).map((r) => (
          <li key={r.seed} className="flex gap-3">
            <span className={cn("w-16 shrink-0", r.ok ? "text-good" : "text-destructive")}>
              {r.ok ? "ok" : "fails"} {r.seed}
            </span>
            <span className="min-w-0 break-all">{dots(r.text)}</span>
          </li>
        ))}
      </ul>
      {broken && (
        <div className="mt-4 rounded-lg border border-primary-ink/50 bg-primary/15 px-3 py-3 font-mono text-sm break-all">
          {dots(steps[at])} <span className="text-muted-foreground">→ {dots(tidy(steps[at]))}</span>
        </div>
      )}
    </VizFrame>
  );
}
