"use client";

import { type ReactNode, useEffect } from "react";
import { showsScenes } from "@/lib/motion";
import { followScroll } from "@/lib/scroll";
import { useStage } from "@/lib/stage";
import { openingAt } from "./opening-timeline";

/** The picture of the open window, or the scene in which the mark opens it as the page scrolls. */
export function OpeningStage({ children }: { children: ReactNode }) {
  const { frame, canvas, state, unable } = useStage("opening", "webgl", async (surface, box) => {
    const { openingScene } = await import("./opening-scene");
    const section = box.closest("section")!;
    let part = 0;
    const show = await openingScene(surface, box, () => (showsScenes() ? part : 1));
    const stop = await followScroll(section, (now) => {
      part = now;
      // In a low window all three lines stand in plain text.
      if (showsScenes()) section.dataset.line = String(openingAt(now).line);
      else delete section.dataset.line;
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
  useEffect(() => {
    // There is nothing to scroll through but a picture.
    if (unable) frame.current?.closest("section")?.setAttribute("data-flat", "");
  }, [unable, frame]);
  return (
    <div ref={frame} data-stage={state} className="scene-box relative">
      {children}
      <canvas ref={canvas} className="stage-canvas" aria-hidden="true" />
    </div>
  );
}
