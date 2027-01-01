"use client";

import { useCallback, useState } from "react";
import { ghUrl } from "@/lib/learn/course";
import { FLOWS, type FlowName } from "@/lib/learn/viz/flows";
import { cn } from "@/lib/utils";
import { StepControls, VizFrame } from "./frame";

/** Some parts of the app and what goes between them, one step after the other. */
export function Flow({ name }: { name: FlowName }) {
  const flow = FLOWS[name];
  const [index, setIndex] = useState(0);
  const move = flow.moves[index];
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(flow.moves.length - 1, i))), [flow]);
  return (
    <VizFrame
      title={flow.title}
      caption={
        <>
          {move.says}{" "}
          <a href={ghUrl(`gh:${move.file}`)} target="_blank" rel="noopener noreferrer" className="font-mono text-xs whitespace-nowrap text-primary-ink underline underline-offset-4">
            {move.file}
          </a>
        </>
      }
      controls={<StepControls index={index} count={flow.moves.length} onChange={go} interval={4200} />}
    >
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {flow.places.map((place) => {
          const here = place.id === move.at;
          return (
            <li
              key={place.id}
              aria-current={here ? "step" : undefined}
              className={cn(
                "min-h-[6.25rem] rounded-lg border p-3 transition-colors duration-250",
                here ? "border-primary-ink bg-primary/20" : "border-border bg-card",
              )}
            >
              <p className={cn("text-sm font-semibold", !here && "text-muted-foreground")}>{place.name}</p>
              {here ? (
                <p className="mt-1.5 font-mono text-[0.72rem] leading-relaxed break-words text-foreground">{move.what}</p>
              ) : (
                <p className="mt-1.5 text-xs text-muted-foreground">{place.note}</p>
              )}
            </li>
          );
        })}
      </ul>
    </VizFrame>
  );
}
