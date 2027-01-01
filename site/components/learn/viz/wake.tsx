"use client";

import { useState } from "react";
import { HAPPENS, SPAN, wait } from "@/lib/learn/viz/wake";
import { Choice, Fact, Range, VizFrame } from "./frame";

/** Looking every so often, or being woken: what it costs and what it misses. */
export function Wake() {
  const [every, setEvery] = useState(50);
  const [how, setHow] = useState<"looks" | "woken">("looks");
  const { looks, seen, worst } = wait(every, how === "woken");
  const x = (ms: number) => (ms / SPAN) * 1000;
  return (
    <VizFrame
      title="Ten seconds of doing nothing"
      caption={
        how === "looks"
          ? `Looking every ${every} ms: ${looks.length} times awake, and a click can wait ${worst} ms. Often is costly, seldom is slow.`
          : `It still looks every ${every} ms, but each click wakes it. ${looks.length} times awake, and nothing waits. Now looking seldom costs nothing.`
      }
      controls={
        <div className="flex w-full flex-col gap-2">
          <Choice label="How it hears of things" value={how} options={[["looks", "It only looks"], ["woken", "Clicks wake it"]]} onChange={setHow} />
          <Range label="Looks every" value={every} shown={`${every} ms`} min={50} max={2000} step={50} onChange={setEvery} />
        </div>
      }
    >
      <svg viewBox="0 0 1000 120" className="h-28 w-full" preserveAspectRatio="none" role="img" aria-label={`${looks.length} looks in ten seconds, four clicks`}>
        {looks.map((at) => (
          <line key={at} x1={x(at)} x2={x(at)} y1={78} y2={112} stroke="var(--muted-foreground)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        ))}
        {seen.map((s) => (
          <g key={s.at}>
            <rect x={x(s.at)} y={34} width={Math.max(0, x(s.noticed) - x(s.at))} height={44} fill="var(--primary)" opacity={0.45} />
            <line x1={x(s.at)} x2={x(s.at)} y1={10} y2={78} stroke="var(--primary-ink)" strokeWidth={3} vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
      <p className="mt-1 mb-3 text-xs text-muted-foreground">Red: {HAPPENS.length} clicks, and how long each waits. Gray: the program is awake.</p>
      <div className="flex gap-2">
        <Fact name="Awake">{looks.length} times</Fact>
        <Fact name="Longest wait" tone={worst > 100 ? "bad" : "good"}>
          {worst} ms
        </Fact>
      </div>
    </VizFrame>
  );
}
