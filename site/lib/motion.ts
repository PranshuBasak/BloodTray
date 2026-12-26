/** How things move on this page. */
export const EASE = "power3.out";
/** Seconds that an answer to the pointer takes. */
export const REACT = 0.25;
/** Seconds that a scene lags behind the scroll. */
export const SCRUB = 0.6;

/** The windows in which a scene stays in place while the page scrolls. app/globals.css has the same. */
const SCENES = "(prefers-reduced-motion: no-preference) and (min-height: 600px)";

export const showsScenes = () => matchMedia(SCENES).matches;
/** Calls `changed` when that changes, as when a phone is turned. */
export function watchScenes(changed: () => void): () => void {
  const query = matchMedia(SCENES);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

export const wantsStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
