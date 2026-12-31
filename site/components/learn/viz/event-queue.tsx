"use client";

import { useState } from "react";
import { EMPTY_QUEUE, push, ROOM, take, type Kind } from "@/lib/learn/viz/queue";
import { cn } from "@/lib/utils";
import { VizButton, VizFrame } from "./frame";

const KINDS: [Kind, string][] = [["click", "Click on the icon"], ["drop", "Drop a file"], ["hotkey", "Press the shortcut"], ["answer", "Answer a dialog"]];
const SHORT: Record<Kind, string> = { click: "tray", drop: "drop", hotkey: "hotkey", answer: "answer" };

/** Be Windows and the app: put events in, take them out, and let it overflow. */
export function EventQueue() {
  const [q, setQ] = useState(EMPTY_QUEUE);
  const last = q.lost.at(-1);
  return (
    <VizFrame
      title={`A queue with ${ROOM} places`}
      caption={
        q.lost.length
          ? `Full. Event ${last!.n} was the oldest one that may go, so it was dropped, ${q.lost.length} so far. An answer never is: the app waits for it.`
          : q.waiting.length
            ? `${q.waiting.length} waiting. The app takes the one that came first. The real queue holds 256.`
            : "Nothing waits. Be Windows for a moment and send something, more than the app takes."
      }
      controls={
        <div className="flex w-full flex-wrap gap-2">
          {KINDS.map(([kind, name]) => (
            <VizButton key={kind} onClick={() => setQ((q) => push(q, kind))}>
              {name}
            </VizButton>
          ))}
          <VizButton active onClick={() => setQ(take)} disabled={!q.waiting.length}>
            The app takes one
          </VizButton>
          <VizButton onClick={() => setQ(EMPTY_QUEUE)} disabled={q.next === 1}>
            Empty it
          </VizButton>
        </div>
      }
    >
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Waiting events, first one first">
        {Array.from({ length: ROOM }, (_, i) => {
          const e = q.waiting[i];
          return (
            <li key={e ? `e${e.n}` : `p${i}`} className={cn("grid h-16 place-items-center rounded-lg border text-center text-xs", !e ? "border-dashed border-border text-muted-foreground/50" : e.kind === "answer" ? "border-good/70 bg-good/10" : "border-primary-ink/60 bg-primary/20")}>
              {e ? (
                <span>
                  <b className="block text-sm">{e.n}</b>
                  {SHORT[e.kind]}
                </span>
              ) : (
                "free"
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">
        Taken: {q.taken.map((e) => e.n).join(", ") || "none"}. Dropped: {q.lost.map((e) => e.n).join(", ") || "none"}.
      </p>
    </VizFrame>
  );
}
