"use client";

import { useState } from "react";
import { add, TYPES, type Whole } from "@/lib/learn/viz/fits";
import { cn } from "@/lib/utils";
import { Choice, Fact, Range, VizFrame } from "./frame";

const START: Record<Whole, number> = { u8: 250, i8: 120, u16: 65_500 };

/** Push a number over the end of its type. */
export function Fits() {
  const [type, setType] = useState<Whole>("u8");
  const [value, setValue] = useState(START.u8);
  const [by, setBy] = useState(3);
  const [least, most] = TYPES[type];
  const { exact, fits, wrapped } = add(type, value, by);
  const place = (n: number) => `${((n - least) / (most - least)) * 100}%`;
  return (
    <VizFrame
      title="How much fits into a type"
      caption={fits ? `${exact} fits: a ${type} goes from ${least} to ${most}. Push the sum over the edge.` : `${exact} doesn't fit into a ${type}. Blood stops the program here. C would go on with ${wrapped} and say nothing.`}
      controls={
        <div className="flex w-full flex-col gap-2">
          <Choice label="Type" value={type} options={[["u8", "u8"], ["i8", "i8"], ["u16", "u16"]]} onChange={(t) => (setType(t), setValue(START[t]))} />
          <Range label="The number" value={value} min={least} max={most} onChange={setValue} />
          <Range label="Add to it" value={by} min={-60} max={60} onChange={setBy} />
        </div>
      }
    >
      <div className="relative mx-3 mt-6 mb-9 h-3 rounded-full bg-muted" aria-hidden>
        <span className="absolute -top-6 text-xs text-muted-foreground">{least}</span>
        <span className="absolute -top-6 right-0 text-xs text-muted-foreground">{most}</span>
        <span className="absolute top-1/2 size-5 -translate-1/2 rounded-full bg-muted-foreground" style={{ left: place(value) }} />
        <span className={cn("absolute top-1/2 size-5 -translate-1/2 rounded-full border-2", fits ? "border-good bg-good/40" : "border-destructive bg-destructive/40")} style={{ left: place(fits ? exact : wrapped) }} />
      </div>
      <div className="flex gap-2">
        <Fact name="In Blood" tone={fits ? "good" : "bad"}>
          {fits ? exact : "stops"}
        </Fact>
        <Fact name="In C">{wrapped}</Fact>
      </div>
    </VizFrame>
  );
}
