"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { progress, timeText, verdict, winner, type Racers } from "@/lib/race";
import { cn } from "@/lib/utils";

const NAMES = { bloodtray: "BloodTray", quant: "QUANT" } as const;

/** Both programs at one job. The visitor drags the clock, or lets it run, and sees how far each has come. */
export function DragRace({ racers, what }: { racers: Racers; what: string }) {
  const longest = Math.max(racers.bloodtray, racers.quant);
  const [share, setShare] = useState(1);
  const [playing, setPlaying] = useState(false);
  const last = useRef(0);
  const id = useId();
  const ms = share * longest;
  const done = progress(racers, ms);
  const first = winner(racers);

  useEffect(() => {
    if (!playing) return;
    // In true time, but never so short or so long that there is nothing to see.
    const lasts = Math.max(1200, Math.min(6000, longest));
    last.current = 0;
    let frame = requestAnimationFrame(function step(t) {
      const passed = last.current ? (t - last.current) / lasts : 0;
      last.current = t;
      setShare((s) => {
        const next = Math.min(1, s + passed);
        if (next >= 1) setPlaying(false);
        return next;
      });
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, longest]);

  return (
    <div>
      {(["bloodtray", "quant"] as const).map((who) => (
        <div key={who} className="mt-3 first:mt-0">
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className={cn("font-semibold", first !== who && "text-muted-foreground")}>{NAMES[who]}</span>
            <span className={cn(done[who] >= 1 ? "text-foreground" : "text-muted-foreground")}>
              {done[who] >= 1 ? `done after ${timeText(racers[who])}` : `${Math.floor(done[who] * 100)} %`}
            </span>
          </div>
          <div className="mt-1.5 h-5 overflow-hidden rounded-md bg-secondary">
            <div className={cn("h-full rounded-md", who === "bloodtray" ? "bg-primary" : "bg-[#868691]")} style={{ width: `${done[who] * 100}%` }} />
          </div>
        </div>
      ))}
      <div className="mt-5 flex items-center gap-4">
        <button
          type="button"
          aria-label={playing ? "Stop the clock" : "Let the clock run"}
          onClick={() => {
            if (!playing && share >= 1) setShare(0);
            setPlaying((p) => !p);
          }}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-foreground text-background transition-opacity hover:opacity-85"
        >
          {playing ? <Pause className="size-4.5" aria-hidden /> : <Play className="ml-0.5 size-4.5" aria-hidden />}
        </button>
        <label htmlFor={id} className="sr-only">
          Drag the clock: {what}
        </label>
        <input
          id={id}
          type="range"
          min={0}
          max={1000}
          value={Math.round(share * 1000)}
          aria-valuetext={`${timeText(ms)}: BloodTray ${Math.floor(done.bloodtray * 100)} per cent, QUANT ${Math.floor(done.quant * 100)} per cent`}
          onChange={(e) => {
            setPlaying(false);
            setShare(Number(e.target.value) / 1000);
          }}
          className="h-11 w-full cursor-ew-resize"
        />
        <output htmlFor={id} className="w-20 shrink-0 text-right text-sm">
          {timeText(ms)}
        </output>
      </div>
      <p className="mt-2 text-sm">
        <strong className="font-semibold">{verdict(racers)}</strong>
        <span className="text-muted-foreground"> · {what}</span>
      </p>
    </div>
  );
}
