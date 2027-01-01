"use client";

// From Bencho (https://bencho.dev/blocks/image-compare), MIT, (c) 2026 Lorenzo Cabra. Changed here: it
// takes the size of its place, a finger can scroll the page over it, and it keeps still on request.
import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { wantsStill } from "@/lib/motion";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Two states of one picture and a line to drag across them. The line bends when it is swung. */
export function ImageCompare({
  before,
  after,
  tags = ["Before", "After"],
  low = false,
  label,
  className = "",
}: {
  before: ReactNode;
  after: ReactNode;
  tags?: [string, string];
  /** The names stand at the lower edge, where they cover nothing of a window. */
  low?: boolean;
  label: string;
  className?: string;
}) {
  const [p, setP] = useState(0.5);
  const [bend, setBend] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [held, setHeld] = useState(false);
  const cur = useRef(0.5);
  const target = useRef<number | null>(null);
  // The ends of the line, and how fast they move.
  const ends = useRef({ x: 0.5, v: 0 });
  const raf = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ v: number; t: number; last: number } | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[entries.length - 1].contentRect;
      setSize({ w: width, h: height });
    });
    observer.observe(box.current!);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf.current);
    };
  }, []);

  // One loop for the glide to a target and for the ends, which catch up with the middle.
  const loop = () => {
    if (raf.current) return;
    let prev = performance.now();
    const step = (t: number) => {
      const dt = Math.min(0.033, (t - prev) / 1000);
      prev = t;
      if (target.current !== null) {
        cur.current += (target.current - cur.current) * (1 - Math.pow(0.0004, dt));
        if (Math.abs(target.current - cur.current) < 0.0005) {
          cur.current = target.current;
          target.current = null;
        }
      }
      const e = ends.current;
      e.v += ((cur.current - e.x) * 620 - e.v * 44) * dt;
      e.x += e.v * dt;
      setP(cur.current);
      setBend(clamp((cur.current - e.x) * (box.current?.clientWidth ?? 0) * 0.5, -26, 26));
      if (target.current === null && Math.abs(cur.current - e.x) < 0.0006 && Math.abs(e.v) < 0.002) {
        e.x = cur.current;
        e.v = 0;
        setBend(0);
        raf.current = 0;
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  const place = (v: number) => {
    target.current = null;
    cur.current = v;
    setP(v);
    if (wantsStill()) ends.current = { x: v, v: 0 };
    else loop();
  };
  const glide = (to: number) => {
    if (wantsStill()) return place(to);
    target.current = to;
    loop();
  };
  const at = (event: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return clamp((event.clientX - r.left) / r.width, 0, 1);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const now = target.current ?? cur.current;
    const to = { ArrowLeft: now - 0.1, ArrowRight: now + 0.1, Home: 0, End: 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    glide(clamp(to, 0, 1));
  };

  // The line goes through the knob, and its ends lag behind.
  const x = p * (size?.w ?? 0);
  const h = size?.h ?? 0;
  const top = (x - bend).toFixed(2);
  const middle = `${(x + bend).toFixed(2)} ${h / 2}`;
  const cut = size
    ? `path("M 0 0 L ${top} 0 Q ${middle} ${top} ${h} L 0 ${h} Z")`
    : `inset(0 ${(1 - p) * 100}% 0 0)`;

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(p * 100)}
      className={`group relative cursor-ew-resize touch-pan-y overflow-hidden select-none ${className}`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        const v = at(event);
        drag.current = { v: 0, t: performance.now(), last: v };
        setHeld(true);
        glide(v);
      }}
      onPointerMove={(event) => {
        const d = drag.current;
        if (!d) return;
        const v = at(event);
        const now = performance.now();
        d.v = (v - d.last) / Math.max(1, now - d.t);
        d.t = now;
        d.last = v;
        place(v);
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        setHeld(false);
        // A flick carries it to the edge it was thrown at.
        if (d && Math.abs(d.v) > 0.0025) glide(d.v > 0 ? 1 : 0);
      }}
      onPointerCancel={() => {
        drag.current = null;
        setHeld(false);
      }}
      onKeyDown={onKeyDown}
    >
      <div className="pointer-events-none">{after}</div>
      <div className="pointer-events-none absolute inset-0" style={{ clipPath: cut }}>
        {before}
      </div>
      <span className={`absolute left-4 rounded-lg bg-background/80 px-3 py-1.5 text-sm ${low ? "bottom-4" : "top-4"}`} hidden={p < 0.22}>
        {tags[0]}
      </span>
      <span className={`absolute right-4 rounded-lg bg-background/80 px-3 py-1.5 text-sm ${low ? "bottom-4" : "top-4"}`} hidden={p > 0.78}>
        {tags[1]}
      </span>
      {size && (
        <svg className="pointer-events-none absolute inset-0 overflow-visible" width={size.w} height={h} aria-hidden="true">
          <path d={`M ${top} 0 Q ${middle} ${top} ${h}`} fill="none" stroke="#fff" strokeWidth="2" />
        </svg>
      )}
      <span
        data-held={held || undefined}
        className="pointer-events-none absolute top-1/2 grid size-11 -translate-1/2 place-items-center rounded-full bg-foreground text-background transition-[scale] duration-250 group-hover:scale-108 data-held:scale-90"
        style={{ left: `${p * 100}%` }}
      >
        <svg width="18" height="11" viewBox="0 0 16 10" aria-hidden="true">
          <path d="M5 1 1 5l4 4M11 1l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );
}
