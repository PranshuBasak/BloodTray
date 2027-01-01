"use client";

import { useState } from "react";
import { FILES, findCopies } from "@/lib/learn/viz/funnel";
import { cn } from "@/lib/utils";
import { Fact, VizButton, VizFrame } from "./frame";

const large = (bytes: number) => (bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`);

/** Leave out one of the questions and see how much more has to be read. */
export function CopyFunnel() {
  const [asked, setAsked] = useState({ size: false, head: false });
  const { afterSize, afterHead, groups, read } = findCopies(FILES, asked);
  const found = groups.flat();
  const rest = (name: string) => (found.includes(name) ? "copy" : !afterSize.includes(name) ? "size" : !afterHead.includes(name) ? "head" : "whole");
  return (
    <VizFrame
      title="Ten files, two pairs of copies"
      caption={
        asked.size && asked.head
          ? `${large(read)} read. Six files were ruled out nearly for free. The two logs begin alike, so only reading all of them tells them apart.`
          : `${large(read)} read, and the same two pairs found. The answer never changes, only what it costs. Switch the cheap questions on.`
      }
      controls={
        <div className="flex flex-wrap gap-2">
          <VizButton active={asked.size} aria-pressed={asked.size} onClick={() => setAsked((a) => ({ ...a, size: !a.size }))}>
            1. Ask for the size
          </VizButton>
          <VizButton active={asked.head} aria-pressed={asked.head} onClick={() => setAsked((a) => ({ ...a, head: !a.head }))}>
            2. Read the first 64 KB
          </VizButton>
          <VizButton active disabled>
            3. Read the whole file
          </VizButton>
        </div>
      }
    >
      <ul className="grid gap-1.5 sm:grid-cols-2">
        {FILES.map((f) => {
          const how = rest(f.name);
          return (
            <li key={f.name} className={cn("flex items-baseline gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors", how === "copy" ? "border-good/60 bg-good/10" : how === "whole" ? "border-primary-ink/60 bg-primary/20" : "border-border opacity-60")}>
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-xs text-muted-foreground">{how === "copy" ? "copy" : how === "whole" ? "read whole, no copy" : how === "size" ? "out by its size" : "out by its start"}</span>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex gap-2">
        <Fact name="Read from the disk">{large(read)}</Fact>
        <Fact name="Read as a whole">{afterHead.length} files</Fact>
      </div>
    </VizFrame>
  );
}
