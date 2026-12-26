"use client";

import type { ReactNode } from "react";
import { followScroll } from "@/lib/scroll";
import { useStage } from "@/lib/stage";
import { openingAt } from "./opening-timeline";

/** The picture of the open window, or the scene in which the mark opens it as the page scrolls. */
export function OpeningStage({ children }: { children: ReactNode }) {
  const { frame, canvas, state } = useStage("opening", "webgl", async (surface, box) => {
    const { openingScene } = await import("./opening-scene");
    const section = box.closest("section")!;
    let part = 0;
    const show = await openingScene(surface, box, () => part);
    const stop = await followScroll(section, (now) => {
      part = now;
      section.dataset.line = String(openingAt(now).line);
    });
    return {
      ...show,
      dispose() {
        stop();
        delete section.dataset.line;
        show.dispose();
      },
    };
  });
  return (
    <div ref={frame} data-stage={state} className="scene-box relative">
      {children}
      <canvas ref={canvas} className="stage-canvas" aria-hidden="true" />
    </div>
  );
}
