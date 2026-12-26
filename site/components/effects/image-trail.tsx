"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { EASE, wantsStill } from "@/lib/motion";
import { onceNear } from "@/lib/near";

/** Pixels the pointer goes before the next picture drops. */
const STEP = 92;

/** Pictures that drop behind the pointer over the section around them, and fade. None drops on the
 * element marked `data-words`. There is one element for each of `pictures`, used in turn. */
export function ImageTrail({ pictures }: { pictures: { src: string; width: number; height: number }[] }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = root.current;
    if (!box || wantsStill() || !matchMedia("(hover: hover)").matches) return;
    const room = box.parentElement!;
    let gone = false;
    let stop = () => {};
    const callOff = onceNear(room, async () => {
      const { gsap } = await import("gsap");
      if (gone) return;
      const all = [...box.children] as HTMLElement[];
      const words = room.querySelector("[data-words]")!;
      let next = 0;
      let last: { x: number; y: number } | null = null;
      const move = (event: PointerEvent) => {
        if (event.pointerType === "touch") return;
        const at = { x: event.clientX, y: event.clientY };
        last ??= at;
        const away = { x: at.x - last.x, y: at.y - last.y };
        if (Math.hypot(away.x, away.y) < STEP) return;
        last = at;
        const text = words.getBoundingClientRect();
        if (at.x > text.left - 60 && at.x < text.right + 60 && at.y > text.top - 40 && at.y < text.bottom + 40) return;
        const place = box.getBoundingClientRect();
        const picture = all[next];
        next = (next + 1) % all.length;
        gsap.killTweensOf(picture);
        const x = at.x - place.left - picture.offsetWidth / 2;
        const y = at.y - place.top - picture.offsetHeight / 2;
        gsap
          .timeline()
          .set(picture, { zIndex: gsap.utils.wrap(0, 1000, next), x: x - away.x * 0.5, y: y - away.y * 0.5, scale: 0.55, rotation: gsap.utils.clamp(-14, 14, away.x * 0.12), opacity: 1 })
          .to(picture, { x, y, scale: 1, duration: 0.55, ease: EASE })
          .to(picture, { y: y + 70, scale: 0.8, opacity: 0, duration: 0.7, ease: "power2.in" }, 0.75);
      };
      const leave = () => {
        last = null;
      };
      room.addEventListener("pointermove", move, { passive: true });
      room.addEventListener("pointerleave", leave, { passive: true });
      stop = () => {
        room.removeEventListener("pointermove", move);
        room.removeEventListener("pointerleave", leave);
        gsap.killTweensOf(all);
      };
    });
    return () => {
      gone = true;
      callOff();
      stop();
    };
  }, []);

  return (
    <div ref={root} data-trail aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {pictures.map(({ src, width, height }, i) => (
        <Image
          key={`${src}${i}`}
          src={src}
          alt=""
          width={width}
          height={height}
          unoptimized
          className="absolute top-0 left-0 w-56 rounded-xl bg-card opacity-0"
        />
      ))}
    </div>
  );
}
