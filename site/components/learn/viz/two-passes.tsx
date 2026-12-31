"use client";

import { useState } from "react";
import { inPasses, inSquare, side } from "@/lib/learn/viz/passes";
import { Choice, Fact, Range, VizFrame } from "./frame";

const CELLS = 31;

/** The neighbours of one pixel, as a square and as two lines. */
export function TwoPasses() {
  const [reach, setReach] = useState(4);
  const [how, setHow] = useState<"square" | "passes">("square");
  const middle = (CELLS - 1) / 2;
  const box = (x: number, y: number, w: number, h: number, key: string) => <rect key={key} x={x} y={y} width={w} height={h} fill="var(--primary)" opacity={0.75} />;
  const n = side(reach);
  const looks = how === "square" ? inSquare(reach) : inPasses(reach);
  return (
    <VizFrame
      title="What one pixel costs"
      caption={
        how === "square"
          ? `A reach of ${reach}: ${n} × ${n} = ${looks} neighbours for a single pixel. Double the reach, and it is about four times as many.`
          : `${n} along the row and ${n} down the column: ${looks} instead of ${inSquare(reach)}, for exactly the same picture. ${inSquare(reach) > looks ? `That is ${(inSquare(reach) / looks).toFixed(1)} times less work.` : "At this size it saves nothing yet."}`
      }
      controls={
        <div className="flex w-full flex-col gap-2">
          <Choice label="How it blurs" value={how} options={[["square", "The whole square"], ["passes", "Row, then column"]]} onChange={setHow} />
          <Range label="Reach" value={reach} shown={`${reach} px`} min={1} max={15} onChange={setReach} />
        </div>
      }
    >
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <svg viewBox={`0 0 ${CELLS} ${CELLS}`} className="size-52 shrink-0 rounded-lg bg-card" role="img" aria-label={`${looks} neighbours`}>
          {how === "square" ? box(middle - reach, middle - reach, n, n, "s") : [box(middle - reach, middle, n, 1, "r"), box(middle, middle - reach, 1, n, "c")]}
          {Array.from({ length: CELLS - 1 }, (_, i) => (
            <path key={i} d={`M${i + 1} 0V${CELLS}M0 ${i + 1}H${CELLS}`} stroke="var(--background)" strokeWidth={0.12} />
          ))}
          <rect x={middle} y={middle} width={1} height={1} fill="var(--foreground)" />
        </svg>
        <div className="flex w-full flex-col gap-2">
          <Fact name="Neighbours for one pixel">{looks}</Fact>
          <Fact name="For a photo of 12 megapixels">{((looks * 12) / 1000).toFixed(2)} billion</Fact>
        </div>
      </div>
    </VizFrame>
  );
}
