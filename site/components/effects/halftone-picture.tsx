"use client";

import Image from "next/image";
import { useStage } from "@/lib/stage";

/** A photo that stands in dots where the browser can draw them. */
export function HalftonePicture({ src, alt, cell = 7 }: { src: string; alt: string; cell?: number }) {
  const { frame, canvas, state } = useStage("halftone", "webgpu", async (surface, box) => {
    const room = box.closest("section")!;
    const { halftoneShow } = await import("./halftone-show");
    return halftoneShow(surface, room, src, cell, room.querySelector("[data-words]")!);
  });
  return (
    <div ref={frame} data-stage={state} className="relative aspect-3/2 md:aspect-auto md:h-[calc(118svh-var(--bar))]">
      <Image src={src} alt={alt} fill sizes="100vw" className="object-cover" />
      <canvas ref={canvas} className="stage-canvas" aria-hidden="true" />
    </div>
  );
}
