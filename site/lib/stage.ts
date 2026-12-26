"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { wantsStill } from "@/lib/motion";
import { onceNear } from "@/lib/near";

/** A canvas that shows this little of itself does not run. */
const LEAST_VISIBLE = 0.15;

/** The one stage that may run: the one that covers most of the window, the first of equals. */
export function pickActive(stages: readonly { id: string; visible: number }[], hidden: boolean): string | null {
  if (hidden) return null;
  let best: { id: string; visible: number } | null = null;
  for (const stage of stages) {
    if (stage.visible >= LEAST_VISIBLE && (!best || stage.visible > best.visible)) best = stage;
  }
  return best?.id ?? null;
}

type Entry = { visible: number; setActive(active: boolean): void };
const stages = new Map<string, Entry>();

function choose() {
  const active = pickActive(
    Array.from(stages, ([id, { visible }]) => ({ id, visible })),
    document.hidden,
  );
  // The one that stops first, so that two never run together.
  for (const [id, stage] of stages) if (id !== active) stage.setActive(false);
  if (active !== null) stages.get(active)?.setActive(true);
}

function enter(id: string, setActive: Entry["setActive"]): Entry {
  if (stages.size === 0) document.addEventListener("visibilitychange", choose);
  const entry = { visible: 0, setActive };
  stages.set(id, entry);
  return entry;
}

function leave(id: string) {
  stages.delete(id);
  if (stages.size === 0) document.removeEventListener("visibilitychange", choose);
  else choose();
}

/** Whether this browser can, and its visitor wants to, see a canvas of this kind move. */
export async function canRun(kind: "webgpu" | "webgl"): Promise<boolean> {
  if (wantsStill()) return false;
  if (kind === "webgl") return Boolean(document.createElement("canvas").getContext("webgl2"));
  try {
    const { gpu } = navigator as Navigator & { gpu?: { requestAdapter(): Promise<object | null> } };
    return Boolean(await gpu?.requestAdapter());
  } catch {
    return false;
  }
}

/** What a canvas shows. It is made paused. */
export type Show = {
  play(): void;
  pause(): void;
  dispose(): void;
  /** Comes true if the show cannot go on, as when the graphics driver restarts. */
  lost?: Promise<unknown>;
};

/** `still`: the picture in the canvas's place shows. The others have a canvas that has drawn. */
export type StageState = "still" | "running" | "paused";

/** Runs a show on a canvas while its frame is the one that covers most of the window. The show is made
 * when the frame comes near, and never if the browser cannot run it. */
export function useStage(
  id: string,
  kind: "webgpu" | "webgl",
  create: (canvas: HTMLCanvasElement, frame: HTMLElement) => Promise<Show>,
): { frame: RefObject<HTMLDivElement | null>; canvas: RefObject<HTMLCanvasElement | null>; state: StageState; unable: boolean } {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<StageState>("still");
  const [unable, setUnable] = useState(false);
  const make = useRef(create);

  useEffect(() => {
    const box = frame.current;
    const surface = canvas.current;
    if (!box || !surface) return;
    let gone = false;
    let show: Show | null = null;
    let active = false;

    const follow = () => {
      if (!show) return;
      if (active) show.play();
      else show.pause();
      setState(active ? "running" : "paused");
    };
    const entry = enter(id, (now) => {
      if (now === active) return;
      active = now;
      follow();
    });
    const seen = new IntersectionObserver(
      (changes) => {
        // Several can come at once on a busy computer. The last is how things are.
        entry.visible = changes[changes.length - 1].intersectionRect.height / innerHeight;
        choose();
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    seen.observe(box);
    const callOff = onceNear(box, async () => {
      try {
        if (gone) return;
        if (!(await canRun(kind))) return setUnable(true);
        if (gone) return;
        const made = await make.current(surface, box);
        if (gone) return made.dispose();
        show = made;
        follow();
        void made.lost?.then(() => {
          if (gone) return;
          show = null;
          made.pause();
          setState("still");
        });
      } catch (error) {
        // The still picture stays.
        console.warn(`The ${id} effect cannot run here.`, error);
        setUnable(true);
      }
    });

    return () => {
      gone = true;
      seen.disconnect();
      callOff();
      leave(id);
      show?.dispose();
    };
  }, [id, kind]);

  return { frame, canvas, state, unable };
}

/** Calls `draw` before each paint while it plays, with the seconds since the last call. */
export function loop(draw: (elapsed: number) => void): { play(): void; pause(): void } {
  let request = 0;
  let last = 0;
  const tick = (now: number) => {
    request = requestAnimationFrame(tick);
    const elapsed = Math.min((now - last) / 1000, 0.1);
    last = now;
    draw(elapsed);
  };
  return {
    play() {
      if (request) return;
      last = performance.now();
      request = requestAnimationFrame(tick);
    },
    pause() {
      cancelAnimationFrame(request);
      request = 0;
    },
  };
}
