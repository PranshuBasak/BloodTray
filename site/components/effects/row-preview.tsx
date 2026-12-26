"use client";

import Image from "next/image";
import { type RefObject, useEffect, useRef } from "react";
import { REACT, wantsStill } from "@/lib/motion";
import { onceNear } from "@/lib/near";
import type { Tool } from "@/lib/tools";
import { previewPlace } from "./preview-place";

const loaded = new Set<string>();
/** Fetches a picture before it is wanted. */
export function fetchShot(shot: string | null | undefined) {
  if (!shot || loaded.has(shot)) return;
  loaded.add(shot);
  new window.Image().src = shot;
}

/** The page of `tool`, beside the pointer while it is over `list`, or beside the row in focus. */
export function RowPreview({ tool, list }: { tool: Tool | null; list: RefObject<HTMLElement | null> }) {
  const card = useRef<HTMLDivElement>(null);
  const last = useRef<Tool | null>(null);
  // The picture stays while the card goes.
  // eslint-disable-next-line react-hooks/refs
  const shown = tool ?? last.current;

  useEffect(() => {
    if (tool) last.current = tool;
  }, [tool]);

  useEffect(() => {
    const box = card.current;
    const rows = list.current;
    if (!box || !rows) return;
    let gone = false;
    let stop = () => {};
    const callOff = onceNear(rows, async () => {
      const { gsap } = await import("gsap");
      if (gone) return;
      const still = wantsStill();
      const slide = { duration: still ? 0 : REACT * 1.8, ease: "power3.out" };
      const toX = gsap.quickTo(box, "x", slide);
      const toY = gsap.quickTo(box, "y", slide);
      const toTurn = gsap.quickTo(box, "rotation", { duration: 0.5, ease: "power2.out" });
      let before = 0;
      const go = (pointer: { x: number; y: number }, jump: boolean) => {
        const bar = document.querySelector("nav")?.getBoundingClientRect().height ?? 0;
        const place = previewPlace(
          pointer,
          { width: box.offsetWidth, height: box.offsetHeight },
          { width: document.documentElement.clientWidth, height: innerHeight - bar },
        );
        if (jump) gsap.set(box, place);
        toX(place.x);
        toY(place.y);
      };
      const move = (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        // It comes up beside the pointer, not from where it last was.
        go({ x: event.clientX, y: event.clientY }, getComputedStyle(box).opacity === "0");
        if (!still) {
          toTurn(gsap.utils.clamp(-5, 5, (event.clientX - before) * 0.35));
          before = event.clientX;
        }
      };
      const focus = (event: FocusEvent) => {
        const row = (event.target as Element).getBoundingClientRect();
        toTurn(0);
        go({ x: row.left + row.width * 0.6, y: row.top + row.height / 2 }, true);
      };
      rows.addEventListener("pointermove", move, { passive: true });
      rows.addEventListener("focusin", focus);
      stop = () => {
        rows.removeEventListener("pointermove", move);
        rows.removeEventListener("focusin", focus);
        gsap.killTweensOf(box);
      };
    });
    return () => {
      gone = true;
      callOff();
      stop();
    };
  }, [list]);

  return (
    <div
      ref={card}
      data-preview={shown?.id ?? ""}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-40 aspect-1000/672 w-[min(440px,40vw)] overflow-hidden rounded-xl border border-foreground/20 bg-card opacity-0 transition-opacity duration-250 data-on:opacity-100"
      data-on={tool ? "" : undefined}
    >
      {shown?.shot && <Image key={shown.id} src={shown.shot} alt="" fill unoptimized className="preview-shot object-cover" />}
    </div>
  );
}
