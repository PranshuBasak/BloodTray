"use client";

import { useCallback, useId, useMemo, useState } from "react";
import { CODE, traceWords } from "@/lib/learn/viz/trace";
import { cn } from "@/lib/utils";
import { Inline } from "@/components/learn/inline";
import { Fact, StepControls, VizFrame } from "./frame";

/** A small function, run one line at a time over a text that the learner may change. */
export function WordTrace() {
  const [text, setText] = useState("red tray");
  const [index, setIndex] = useState(0);
  const id = useId();
  const moments = useMemo(() => traceWords(text), [text]);
  const now = moments[Math.min(index, moments.length - 1)];
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(moments.length - 1, i))), [moments]);
  return (
    <VizFrame title="Run it line by line" caption={<Inline text={now.says} />} controls={<StepControls index={Math.min(index, moments.length - 1)} count={moments.length} onChange={go} interval={700} />}>
      <label htmlFor={id} className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">Your text</span>
        <input id={id} value={text} maxLength={18} onChange={(e) => (setText(e.target.value.replace(/[^\x20-\x7e]/g, "")), setIndex(0))} className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-1.5 font-mono outline-none focus:border-primary-ink" />
      </label>
      <div className="mt-4 flex flex-wrap gap-1" aria-hidden>
        {[...text].map((c, i) => (
          <span key={i} className={cn("grid size-8 place-items-center rounded-md border font-mono text-sm", i === now.i ? "border-primary-ink bg-primary text-primary-foreground" : "border-border bg-card")}>
            {c === " " ? "·" : c}
          </span>
        ))}
      </div>
      <pre className="mt-4 overflow-x-auto rounded-lg border border-border bg-card py-2 font-mono text-[0.8rem] leading-relaxed">
        {CODE.map((line, i) => (
          <div key={i} aria-current={i === now.line ? "step" : undefined} className={cn("border-l-2 px-3", i === now.line ? "border-primary-ink bg-primary/25" : "border-transparent text-muted-foreground")}>
            {line}
          </div>
        ))}
      </pre>
      <div className="mt-3 flex gap-2">
        <Fact name="i">{now.i ?? "–"}</Fact>
        <Fact name="inside">{now.inside === null ? "–" : String(now.inside)}</Fact>
        <Fact name="count">{now.count ?? "–"}</Fact>
      </div>
    </VizFrame>
  );
}
