"use client";

import { type KeyboardEvent, useState } from "react";

/** One number over time. The line above says which bar is pointed at, or which is the highest. */
export function Bars({ title, unit, bars }: { title: string; unit: string; bars: { label: string; value: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const top = bars.reduce((best, bar) => (bar.value > best.value ? bar : best));
  const shown = at === null ? undefined : bars[at];
  const step = (event: KeyboardEvent) => {
    const last = bars.length - 1;
    const to = { ArrowLeft: Math.max(0, (at ?? last + 1) - 1), ArrowRight: Math.min(last, (at ?? -1) + 1), Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setAt(to);
  };
  return (
    <section role="group" aria-label={title} className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lg leading-tight tracking-[-0.01em]">{title}</h2>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {shown ? `${shown.label}: ${shown.value.toLocaleString("en")}` : top.value ? `Most: ${top.value.toLocaleString("en")} ${top.label.startsWith("week") ? "in the" : "on"} ${top.label}` : "Nothing yet"}
        </p>
      </div>
      <div
        role="img"
        aria-label={`${title}. The arrow keys go from bar to bar.`}
        tabIndex={0}
        onKeyDown={step}
        onBlur={() => setAt(null)}
        onPointerLeave={() => setAt(null)}
        className="mt-4 flex h-44 rounded-sm border-b"
      >
        {bars.map(({ label, value }, i) => (
          <div key={label + i} data-bar onPointerEnter={() => setAt(i)} className="flex h-full min-w-0 flex-1 items-end px-px">
            <div
              className={`mx-auto w-full max-w-12 rounded-t-[4px] ${at === i ? "bg-foreground" : "bg-primary"}`}
              style={{ height: value ? `max(2px, ${(value / top.value) * 100}%)` : 0 }}
            />
          </div>
        ))}
      </div>
      <p aria-hidden="true" className="mt-2 flex justify-between text-sm text-muted-foreground">
        <span>{bars[0].label}</span>
        {bars.length > 1 && <span>{bars[bars.length - 1].label}</span>}
      </p>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">{unit}</th>
          </tr>
        </thead>
        <tbody>
          {bars.map(({ label, value }, i) => (
            <tr key={label + i}>
              <th scope="row">{label}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
