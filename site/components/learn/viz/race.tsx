"use client";

import { useState } from "react";
import { DragRace } from "@/components/drag-race";
import { timingsOf } from "@/lib/compare";
import { VizButton } from "./frame";

const JOBS: [tool: string, name: string][] = [
  ["count", "Word count"],
  ["blur", "Blur"],
  ["rotate", "Rotate"],
  ["duplicate", "Duplicates"],
  ["mp4", "Convert to MP4"],
];

/** A few measured jobs of both programs, with a clock to drag. */
export function Race() {
  const [tool, setTool] = useState("blur");
  const [timing] = timingsOf(tool);
  return (
    <figure className="not-prose my-8 rounded-xl border border-border bg-card p-5" data-own-keys="">
      <div className="mb-5 flex flex-wrap gap-2">
        {JOBS.map(([id, name]) => (
          <VizButton key={id} active={tool === id} aria-pressed={tool === id} onClick={() => setTool(id)}>
            {name}
          </VizButton>
        ))}
      </div>
      {timing && <DragRace key={tool} racers={timing} what={timing.what} />}
    </figure>
  );
}
