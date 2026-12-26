/** How things move on this page. */
export const EASE = "power3.out";
/** Seconds that an entrance takes. */
export const ENTER = 0.9;
/** Seconds that an answer to the pointer takes. */
export const REACT = 0.25;
/** Seconds that a scene lags behind the scroll. */
export const SCRUB = 0.6;

export const wantsStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
