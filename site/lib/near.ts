/** Runs `work` in the first quiet moment after the page has loaded. */
function afterLoad(work: () => void) {
  if (document.readyState !== "complete") {
    addEventListener("load", () => afterLoad(work), { once: true });
  } else if ("requestIdleCallback" in window) {
    requestIdleCallback(work, { timeout: 1200 });
  } else {
    setTimeout(work, 200);
  }
}

/** What a visitor does first. The pointer mostly moves before the page does. */
const SIGNS = ["scroll", "pointermove", "touchstart", "keydown"] as const;

/** Lets the browser draw and answer between two pieces of work. */
export const pause = () => new Promise<void>((go) => setTimeout(go, 0));

/** Calls `arrive` once, when `element` is less than a window away. What is under the first screen is that
 * from the start, but costs nothing until someone is there to scroll. Returns how to call it off. */
export function onceNear(element: Element, arrive: () => void): () => void {
  const near = new IntersectionObserver(
    (changes) => {
      if (!changes.some((change) => change.isIntersecting)) return;
      near.disconnect();
      afterLoad(arrive);
    },
    { rootMargin: "100% 0px" },
  );
  const forget = () => {
    for (const sign of SIGNS) removeEventListener(sign, start);
  };
  const start = () => {
    forget();
    near.observe(element);
  };
  if (scrollY === 0 && element.getBoundingClientRect().top > innerHeight / 2) {
    for (const sign of SIGNS) addEventListener(sign, start, { passive: true });
  } else {
    start();
  }
  return () => {
    forget();
    near.disconnect();
  };
}
