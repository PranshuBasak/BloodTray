"use client";

import { useState } from "react";
import { floor, timeLeft } from "@/lib/learn/viz/amdahl";
import { Fact, Range, VizFrame } from "./frame";

const MOST = 64;

/** More threads, and the part that they can't help with. */
export function Amdahl() {
  const [share, setShare] = useState(80);
  const [threads, setThreads] = useState(4);
  const now = timeLeft(share / 100, threads);
  const x = (n: number) => (Math.log2(n) / Math.log2(MOST)) * 600;
  const line = Array.from({ length: MOST }, (_, i) => `${x(i + 1).toFixed(1)} ${(100 - timeLeft(share / 100, i + 1) * 96).toFixed(1)}`).join("L");
  return (
    <VizFrame
      title="The part that nobody can share"
      caption={
        share === 0
          ? "Nothing can be shared, so more threads change nothing."
          : `${threads === 1 ? "One thread: the whole time." : `${threads} threads need ${Math.round(now * 100)} % of the time.`} ${share === 100 ? "Everything can be shared here, which hardly ever happens." : `It never gets below ${Math.round(floor(share / 100) * 100)} %, whatever PC you buy.`}`
      }
      controls={
        <div className="flex w-full flex-col gap-2">
          <Range label="Can be shared" value={share} shown={`${share} %`} min={0} max={100} step={5} onChange={setShare} />
          <Range label="Threads" value={threads} min={1} max={MOST} onChange={setThreads} />
        </div>
      }
    >
      <svg viewBox="-6 0 612 104" className="h-auto w-full" role="img" aria-label={`Time by the number of threads, ${share} per cent shared`}>
        <path d={`M0 ${100 - floor(share / 100) * 96}H600`} stroke="var(--muted-foreground)" strokeDasharray="6 5" />
        <path d={`M${line}`} fill="none" stroke="var(--primary-ink)" strokeWidth={2.5} />
        <circle cx={x(threads)} cy={100 - now * 96} r={5} fill="var(--foreground)" />
      </svg>
      <p className="mt-1 mb-3 text-xs text-muted-foreground">From 1 thread on the left to {MOST} on the right. The lower the line, the less time.</p>
      <div className="flex gap-2">
        <Fact name="Faster by">{(1 / now).toFixed(1)} ×</Fact>
        <Fact name="At best">{share === 100 ? "no limit" : `${(1 / floor(share / 100)).toFixed(1)} ×`}</Fact>
      </div>
    </VizFrame>
  );
}
