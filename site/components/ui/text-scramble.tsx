"use client";

// From beUI (https://beui.dev/components/motion/text-animation/text-scramble), MIT. Changed here: it asks
// the browser itself about reduced motion, in place of an animation library.
import { useEffect, useRef, useState } from "react";
import { wantsStill } from "@/lib/motion";

const GLYPHS = "abcdefghjkmnpqrstuvwxyz0123456789#%&?/";

/** Text whose letters run through others before each new `text` settles. Give it a font in which all
 * letters are equally wide. */
export function TextScramble({ text, duration, className = "" }: { text: string; duration?: number; className?: string }) {
  const [display, setDisplay] = useState(text);
  const shown = useRef(text);

  useEffect(() => {
    if (shown.current === text) return;
    shown.current = text;
    const letters = [...text];
    const startedAt = performance.now();
    const lasts = wantsStill() ? 0 : (duration ?? Math.min(760, Math.max(420, letters.length * 32)));
    let frame = 0;
    let last = -Infinity;
    const animate = (now: number) => {
      const progress = lasts ? Math.min((now - startedAt) / lasts, 1) : 1;
      if (progress === 1) {
        setDisplay(text);
        return;
      }
      if (now - last >= 40) {
        last = now;
        const settled = Math.floor(progress * letters.length);
        setDisplay(
          letters
            .map((letter, i) => (i < settled || letter === " " ? letter : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
            .join(""),
        );
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frame);
      // A text that is replaced on its way starts anew from the one that comes.
      shown.current = "";
    };
  }, [duration, text]);

  return (
    <span className={`inline-block whitespace-pre ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{display}</span>
    </span>
  );
}
