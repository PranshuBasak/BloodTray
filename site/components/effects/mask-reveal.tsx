"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { showsScenes, watchScenes } from "@/lib/motion";
import { onceNear } from "@/lib/near";
import { followScroll } from "@/lib/scroll";
import { revealAt } from "./reveal-timeline";

/** A subject without its background. While the page scrolls, its photo opens from the subject's own
 * outline and closes to it again. The two pictures are of one size. */
export function MaskReveal({ photo, cutout, alt, children }: { photo: string; cutout: string; alt: string; children: ReactNode }) {
  const scene = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const opening = useRef<HTMLDivElement>(null);
  const moves = useSyncExternalStore(watchScenes, showsScenes, () => false);

  useEffect(() => {
    const box = opening.current;
    const text = words.current;
    const place = scene.current;
    if (!moves || !place || !box || !text) return;
    let gone = false;
    let stop = () => {};
    const show = (part: number) => {
      const { size, words: shown } = revealAt(part);
      box.style.setProperty("--size", `${size * 100}%`);
      box.style.visibility = size === 1 ? "hidden" : "visible";
      // The whole photo needs no mask, and is quicker without one.
      box.style.maskImage = size === 11 ? "none" : "";
      text.style.opacity = String(shown);
    };
    const callOff = onceNear(place, async () => {
      const end = await followScroll(place, show);
      if (gone) end();
      else stop = end;
    });
    return () => {
      gone = true;
      callOff();
      stop();
      box.style.visibility = "";
      text.style.opacity = "";
    };
  }, [moves]);

  return (
    <div id="cutout-scene" ref={scene} className="scroll-scene">
      <div className="reveal-pin scene-pin overflow-hidden">
        <div className="reveal-box">
          <Image src={cutout} alt={alt} width={1600} height={1060} sizes="(min-width: 768px) 110vw, 190vw" className="size-full" />
          <div
            ref={opening}
            className="reveal-photo invisible absolute inset-0"
            style={{ "--outline": `url(${cutout})` } as React.CSSProperties}
          >
            <Image src={photo} alt="" width={1600} height={1060} sizes="(min-width: 768px) 110vw, 190vw" className="size-full" />
          </div>
        </div>
        <div ref={words} className="reveal-words">
          {children}
        </div>
      </div>
    </div>
  );
}
