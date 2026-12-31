"use client";

import { useState } from "react";
import { compare, type AppNumbers } from "@/lib/compare";
import { cn } from "@/lib/utils";

type View = { key: keyof AppNumbers; name: string; unit: string; says: string };
const VIEWS: View[] = [
  { key: "openMs", name: "Start", unit: "ms", says: "From the start of the program until its window is there. The middle of seven starts." },
  { key: "hiddenWorkingSetMb", name: "Memory, hidden", unit: "MB", says: "While the app only waits beside the clock, where it is most of the day. BloodTray hands its memory back to Windows when it hides and gets it again when you open it." },
  { key: "workingSetMb", name: "Memory, open", unit: "MB", says: "With the window open. Here QUANT is ahead: Blood’s young window library takes more." },
  { key: "idleOpenPercent", name: "Processor", unit: "% of a core", says: "With the window open and nobody touching it, measured over 40 seconds." },
  { key: "programMb", name: "Program", unit: "MB", says: "The size of the .exe itself." },
  { key: "folderMb", name: "On the disk", unit: "MB", says: "The whole folder. QUANT brings ffmpeg, Node.js and yt-dlp along. For BloodTray’s video tools you install ffmpeg yourself." },
];

const NAMES = { bloodtray: "BloodTray", quant: "QUANT" } as const;

/** The two programs themselves, from one side at a time. Shorter bars are better. */
export function Perspectives() {
  const [view, setView] = useState(VIEWS[0]);
  const values = { bloodtray: compare.app.bloodtray[view.key], quant: compare.app.quant[view.key] };
  const most = Math.max(values.bloodtray, values.quant, 0.0001);
  return (
    <div>
      <div role="group" aria-label="What to compare" className="flex flex-wrap gap-1">
        {VIEWS.map((one) => (
          <button
            key={one.key}
            type="button"
            aria-pressed={one.key === view.key}
            onClick={() => setView(one)}
            className="cursor-pointer rounded-lg px-3.5 py-2.5 text-sm text-muted-foreground transition-colors duration-250 hover:text-foreground aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {one.name}
          </button>
        ))}
      </div>
      <dl className="mt-10 space-y-6" aria-live="polite">
        {(["bloodtray", "quant"] as const).map((who) => {
          const best = values[who] < values[who === "quant" ? "bloodtray" : "quant"];
          return (
            <div key={who} className="grid items-center gap-x-6 gap-y-2 sm:grid-cols-[7rem_minmax(0,1fr)_9rem]">
              <dt className={cn("font-semibold", !best && "text-muted-foreground")}>{NAMES[who]}</dt>
              <dd className="contents">
                <span aria-hidden className="block h-9 rounded-md bg-secondary">
                  <span
                    className={cn("block h-full rounded-md transition-[width] duration-500 ease-out motion-reduce:transition-none", who === "bloodtray" ? "bg-primary" : "bg-[#868691]")}
                    style={{ width: `${Math.max(0.6, (values[who] / most) * 100)}%` }}
                  />
                </span>
                <span className={cn(best ? "font-semibold" : "text-muted-foreground")}>
                  {values[who]} {view.unit}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="mt-6 max-w-[41em] text-muted-foreground">Shorter is better. {view.says}</p>
    </div>
  );
}
