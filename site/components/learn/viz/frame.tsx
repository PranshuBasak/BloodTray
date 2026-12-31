"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useStill } from "@/components/learn/use-still";
import { cn } from "@/lib/utils";

/**
 * The card every interactive visual sits in: a title, the drawing, a caption that says in words what the
 * drawing shows (read out by screen readers when it changes), and optional controls underneath.
 */
export function VizFrame({
  title,
  caption,
  controls,
  children,
  className,
}: {
  title: string;
  caption?: React.ReactNode;
  controls?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <figure className={cn("not-prose learn-viz my-8 overflow-hidden rounded-xl border border-border bg-background", className)} data-own-keys="">
      <figcaption className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs font-semibold text-muted-foreground">
        <span className="size-1.5 rounded-full bg-primary" aria-hidden /> {title}
      </figcaption>
      <div className="px-3 py-4 sm:px-5">{children}</div>
      {caption !== undefined && (
        <p aria-live="polite" className="min-h-[3.2em] border-t border-border bg-card px-4 py-3 text-sm leading-relaxed text-foreground">
          {caption}
        </p>
      )}
      {controls && <div className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-4 py-3">{controls}</div>}
    </figure>
  );
}

/** A slider with its name and what it stands at. */
export function Range({ label, value, shown, ...props }: { label: string; value: number; shown?: string; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  const { onChange, ...rest } = props;
  return (
    <label className="grid w-full grid-cols-2 items-center gap-x-3 text-xs sm:grid-cols-[7.5rem_minmax(0,1fr)_4.5rem]">
      <span className="text-muted-foreground">{label}</span>
      <input type="range" {...rest} value={value} aria-valuetext={shown} onChange={(e) => onChange(Number(e.target.value))} className="order-last col-span-2 h-6 w-full cursor-ew-resize scheme-dark sm:order-none sm:col-span-1" />
      <span className="text-right font-semibold">{shown ?? value}</span>
    </label>
  );
}

/** One of a few, as buttons in a row. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([id, name]) => (
        <VizButton key={id} active={value === id} aria-pressed={value === id} onClick={() => onChange(id)}>
          {name}
        </VizButton>
      ))}
    </div>
  );
}

/** A number that matters, with what it is. */
export function Fact({ name, children, tone }: { name: string; children: React.ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="min-w-0 flex-1 rounded-lg bg-card px-3 py-2">
      <p className="text-xs text-muted-foreground">{name}</p>
      <p className={cn("mt-0.5 truncate text-lg font-semibold", tone === "good" && "text-good", tone === "bad" && "text-destructive")}>{children}</p>
    </div>
  );
}

export function VizButton({ active, className, ...props }: React.ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-pre transition-colors disabled:opacity-40",
        active ? "border-primary-ink bg-primary-ink/15 text-foreground" : "border-border text-muted-foreground hover:border-primary-ink hover:text-foreground",
        className,
      )}
    />
  );
}

/**
 * Back / next / play / reset over a list of states. Arrow keys work while focus is inside the visual. Autoplay
 * stops at the last state and never starts by itself when the visitor asked for reduced motion.
 */
export function StepControls({ index, count, onChange, interval = 1600 }: { index: number; count: number; onChange: (i: number) => void; interval?: number }) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const reduce = useStill();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!playing) return;
    if (index >= count - 1) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- autoplay ends at the last state
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => onChange(index + 1), (reduce ? interval * 1.5 : interval) / speed);
    return () => clearTimeout(t);
  }, [playing, index, count, onChange, interval, reduce, speed]);

  useEffect(() => {
    const root = ref.current?.closest(".learn-viz");
    if (!root) return;
    const onKey = (e: Event) => {
      const k = (e as KeyboardEvent).key;
      if (k === "ArrowRight") onChange(Math.min(count - 1, index + 1));
      else if (k === "ArrowLeft") onChange(Math.max(0, index - 1));
      else return;
      e.preventDefault();
    };
    root.addEventListener("keydown", onKey);
    return () => root.removeEventListener("keydown", onKey);
  }, [index, count, onChange]);

  return (
    <div ref={ref} className="flex w-full flex-wrap items-center gap-2">
      <VizButton onClick={() => onChange(index - 1)} disabled={index === 0} aria-label="Previous state">
        <ChevronLeft className="size-3.5" aria-hidden /> Back
      </VizButton>
      <VizButton onClick={() => onChange(index + 1)} disabled={index >= count - 1} aria-label="Next state">
        Next <ChevronRight className="size-3.5" aria-hidden />
      </VizButton>
      <VizButton onClick={() => (index >= count - 1 ? (onChange(0), setPlaying(true)) : setPlaying((p) => !p))} aria-pressed={playing}>
        {playing ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />} {playing ? "Pause" : "Play"}
      </VizButton>
      <VizButton onClick={() => (setPlaying(false), onChange(0))} aria-label="Back to the start">
        <RotateCcw className="size-3.5" aria-hidden />
      </VizButton>
      <VizButton onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : s === 4 ? 0.5 : 1))} aria-label={`Speed ${speed}, press to change`}>
        {speed === 0.5 ? "½" : speed} ×
      </VizButton>
      <span className="ml-auto text-xs text-muted-foreground tabular-nums">
        {index + 1} / {count}
      </span>
    </div>
  );
}
