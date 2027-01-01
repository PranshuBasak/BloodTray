"use client";

import { useMemo, useState } from "react";
import { burst, pace } from "@/lib/learn/viz/pacer";
import { Fact, Range, VizFrame } from "./frame";

const COUNT = 80;
const SHOWN = 420;

/** A download in bursts, held to a speed. */
export function PacketPacer() {
  const [mbit, setMbit] = useState(5);
  const packets = useMemo(() => burst(COUNT), []);
  const sent = useMemo(() => pace(packets, mbit), [packets, mbit]);
  const worst = Math.max(...sent.map((p) => p.out - p.at));
  const end = sent.at(-1)!.out;
  const x = (ms: number) => (ms / SHOWN) * 600;
  const smooth = worst < 20;
  return (
    <VizFrame
      title="Bursts in, a steady stream out"
      caption={smooth ? `At ${mbit} Mb/s the packets hardly wait. The limit is above what is sent.` : `The last packet waits ${Math.round(worst)} ms. None is lost: the sender notices that answers come late, and sends less.`}
      controls={<Range label="Limit" value={mbit} shown={`${mbit} Mb/s`} min={2} max={20} onChange={setMbit} />}
    >
      <svg viewBox="0 0 600 110" preserveAspectRatio="none" className="h-32 w-full" role="img" aria-label={`${COUNT} packets, through after ${Math.round(end)} milliseconds`}>
        {sent.map((p, i) => (
          <g key={i} strokeWidth={1.5}>
            <line x1={x(p.at) + (i % 10) * 1.6} x2={x(p.at) + (i % 10) * 1.6} y1={4} y2={42} stroke="var(--muted-foreground)" vectorEffect="non-scaling-stroke" />
            <line x1={x(p.out)} x2={x(p.out)} y1={66} y2={104} stroke="var(--primary-ink)" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
      <p className="mt-1 mb-3 text-xs text-muted-foreground">Above: packets as they come. Below: as they are let through.</p>
      <div className="flex gap-2">
        <Fact name="Through after">{Math.round(end)} ms</Fact>
        <Fact name="Longest wait">{Math.round(worst)} ms</Fact>
        <Fact name="Lost">0</Fact>
      </div>
    </VizFrame>
  );
}
