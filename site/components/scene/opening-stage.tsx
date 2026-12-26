"use client";

import type { ReactNode } from "react";
import { SCRUB } from "@/lib/motion";
import { useStage } from "@/lib/stage";
import { openingAt } from "./opening-timeline";

/** The picture of the open window, or the scene in which the mark opens it as the page scrolls. */
export function OpeningStage({ children }: { children: ReactNode }) {
  const { frame, canvas, state } = useStage("opening", "webgl", async (surface, box) => {
    const [{ openingScene }, { gsap }, { ScrollTrigger }] = await Promise.all([
      import("./opening-scene"),
      import("gsap"),
      import("gsap/ScrollTrigger"),
    ]);
    gsap.registerPlugin(ScrollTrigger);
    const section = box.closest("section")!;
    const scroll = { p: 0 };
    const show = await openingScene(surface, box, () => scroll.p);
    const follow = gsap.to(scroll, {
      p: 1,
      ease: "none",
      onUpdate: () => {
        section.dataset.line = String(openingAt(scroll.p).line);
      },
      scrollTrigger: { trigger: section, start: "top top", end: "bottom bottom", scrub: SCRUB },
    });
    section.dataset.line = String(openingAt(scroll.p).line);
    return {
      ...show,
      dispose() {
        follow.scrollTrigger?.kill();
        follow.kill();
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
