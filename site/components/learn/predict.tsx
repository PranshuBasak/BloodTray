"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { Inline } from "./inline";

/**
 * A guess before the experiment: what is underneath shows once the learner has made one, or doesn't want to.
 * It isn't counted. A wrong guess is the best reason to look closely.
 */
export function Predict({ q, options, answer, explain, children }: { q: string; options: string[]; answer: number; explain: string; children: React.ReactNode }) {
  const [guess, setGuess] = useState<number | "none" | null>(null);
  const id = useId();
  const open = guess !== null;
  return (
    <div className="my-6">
      <div role="group" aria-labelledby={id} className="not-prose rounded-xl border border-dashed border-primary-ink/60 p-5 text-foreground">
        <p id={id} className="font-semibold leading-relaxed">
          <span className="learn-eyebrow mr-2">Guess first</span>
          <Inline text={q} />
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {options.map((option, i) => (
            <button
              key={option}
              type="button"
              disabled={open}
              aria-pressed={guess === i}
              onClick={() => setGuess(i)}
              className={cn(
                "rounded-xl border px-3.5 py-2 text-left text-sm transition-colors",
                !open ? "border-border hover:border-primary-ink" : i === answer ? "border-good/70 bg-good/10" : guess === i ? "border-destructive/70 bg-destructive/10" : "border-border opacity-60",
              )}
            >
              <Inline text={option} />
            </button>
          ))}
        </div>
        {open ? (
          <p role="status" className="mt-4 text-sm leading-relaxed text-muted-foreground">
            {guess !== "none" && <strong className={guess === answer ? "text-good" : "text-foreground"}>{guess === answer ? "Yes. " : "Not this time. "}</strong>}
            <Inline text={explain} /> Now try it yourself.
          </p>
        ) : (
          <button type="button" onClick={() => setGuess("none")} className="mt-4 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Skip the guess
          </button>
        )}
      </div>
      {open && children}
    </div>
  );
}
