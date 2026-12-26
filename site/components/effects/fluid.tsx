"use client";

import { useStage } from "@/lib/stage";

/** The hero's light. Without a canvas it is a glow that stands still. */
export function Fluid() {
  const { frame, canvas, state } = useStage("fluid", "webgpu", async (surface, box) => {
    const room = box.closest("section")!;
    const { fluidShow } = await import("./fluid-show");
    return fluidShow(surface, room, document.getElementById("light")!, room.querySelector("[data-words]")!);
  });
  return (
    <div ref={frame} data-stage={state} className="absolute inset-0 -z-10">
      <div className="glow absolute inset-0" />
      <canvas ref={canvas} className="stage-canvas" aria-hidden="true" />
    </div>
  );
}
