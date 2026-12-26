"use client";

import Image from "next/image";
import { type MouseEvent, useRef, useState } from "react";
import { TextScramble } from "@/components/ui/text-scramble";
import { useStage } from "@/lib/stage";

/** A picture that a press turns into the next of `formats`, with a wave from where it was pressed. */
export function ConvertDemo({ src, alt, name, formats }: { src: string; alt: string; name: string; formats: string[] }) {
  const [at, setAt] = useState(0);
  const drop = useRef<((x: number, y: number) => void) | null>(null);
  const { frame, canvas, state } = useStage("ripple", "webgpu", async (surface) => {
    const { rippleShow } = await import("./effects/ripple-show");
    const show = await rippleShow(surface, src);
    drop.current = show.drop;
    return show;
  });
  const press = (event: MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    // A press from the keyboard has no place.
    if (event.detail === 0) drop.current?.(0.5, 0.5);
    else drop.current?.((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
    setAt((now) => (now + 1) % formats.length);
  };

  return (
    <div>
      <button
        type="button"
        onClick={press}
        aria-label="Turn the picture into the next format"
        className="mt-12 block w-full cursor-pointer overflow-hidden rounded-xl"
      >
        <div ref={frame} data-stage={state} className="relative">
          <Image src={src} alt={alt} width={1600} height={900} sizes="92vw" className="w-full" />
          <canvas ref={canvas} className="stage-canvas" aria-hidden="true" />
        </div>
      </button>
      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3">
        <p data-file aria-live="polite" className="font-mono text-[clamp(1.375rem,3.6vw,3rem)] tracking-tight">
          <TextScramble text={`${name}.${formats[at]}`} />
        </p>
        <p className="text-muted-foreground">Press the picture.</p>
      </div>
    </div>
  );
}
