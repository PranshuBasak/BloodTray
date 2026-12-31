"use client";

import { useState } from "react";
import { average, BLOCK_MS, delayOf, play } from "@/lib/learn/viz/deadline";
import { Fact, Range, VizFrame } from "./frame";

const BLOCKS = 60;

/** Blocks of live sound against the clock. */
export function Deadline() {
  const [usual, setUsual] = useState(1);
  const [slow, setSlow] = useState(8);
  const [ahead, setAhead] = useState(0);
  const work = { usual, slow, every: 15 };
  const blocks = play(work, ahead, BLOCKS);
  const late = blocks.filter((b) => b.late).length;
  const most = Math.max((ahead + 1) * BLOCK_MS, ...blocks.map((b) => b.ready - (b.n + 1) * BLOCK_MS)) * 1.1;
  const y = (ms: number) => 100 - (ms / most) * 100;
  return (
    <VizFrame
      title="A deadline every ten milliseconds"
      caption={
        late === 0
          ? `Every block is in time. Work takes ${average(work).toFixed(1)} ms on average. Make the slow block slower until it crackles.`
          : usual > BLOCK_MS
            ? `Each block takes longer than ${BLOCK_MS} ms, so it falls further behind. No reserve helps against that.`
            : `${late} of ${BLOCKS} blocks come too late, though the average is only ${average(work).toFixed(1)} ms. Keep more blocks ready, and it is quiet again. The price is delay.`
      }
      controls={
        <div className="flex w-full flex-col gap-2">
          <Range label="Usual work" value={usual} shown={`${usual} ms`} min={0.5} max={12} step={0.5} onChange={setUsual} />
          <Range label="Every 15th block" value={slow} shown={`${slow} ms`} min={1} max={60} onChange={setSlow} />
          <Range label="Kept ready" value={ahead} shown={`${ahead} blocks`} min={0} max={6} onChange={setAhead} />
        </div>
      }
    >
      <svg viewBox="0 0 600 100" preserveAspectRatio="none" className="h-36 w-full" role="img" aria-label={`${late} of ${BLOCKS} blocks are late`}>
        {blocks.map((b) => {
          const took = b.ready - (b.n + 1) * BLOCK_MS;
          return <rect key={b.n} x={b.n * 10 + 1} width={8} y={y(took)} height={100 - y(took)} fill={b.late ? "var(--primary-ink)" : "var(--good)"} opacity={b.late ? 1 : 0.6} />;
        })}
        <line x1={0} x2={600} y1={y((ahead + 1) * BLOCK_MS)} y2={y((ahead + 1) * BLOCK_MS)} stroke="var(--foreground)" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-1 mb-3 text-xs text-muted-foreground">Each bar is a block, as high as the time until it is ready. The dashed line is the deadline.</p>
      <div className="flex gap-2">
        <Fact name="Crackles" tone={late ? "bad" : "good"}>
          {late}
        </Fact>
        <Fact name="You hear it after">{delayOf(ahead)} ms</Fact>
      </div>
    </VizFrame>
  );
}
