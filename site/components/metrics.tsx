"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { counts, leaveHit, MAY_COUNT, OPT_OUT, send, viewHit } from "@/lib/metrics";

export function optedOut(): boolean {
  try {
    return localStorage.getItem(OPT_OUT) !== null;
  } catch {
    return false;
  }
}

function mayCount(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return counts && MAY_COUNT({ doNotTrack: nav.doNotTrack, globalPrivacyControl: nav.globalPrivacyControl, webdriver: nav.webdriver, optedOut: optedOut() });
}

/** Counts a view of the page, how it ended, and downloads. At most three small requests a view, straight to
 * the database, so that the site itself stays files that cost nothing to serve. */
export function Metrics() {
  const path = usePathname();
  const before = useRef(false);

  useEffect(() => {
    const inside = before.current;
    before.current = true;
    if (!mayCount()) return;
    const start = performance.now();
    let scrolled = 0;
    let section: string | null = null;
    let viewed = false;
    let left = false;

    const view = () => {
      viewed = true;
      send(
        viewHit({
          url: location.href,
          // Between pages of the site the browser keeps the referrer of the first.
          referrer: inside ? location.origin : document.referrer,
          agent: navigator.userAgent,
          language: navigator.language,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          width: innerWidth,
          touch: navigator.maxTouchPoints > 0,
        }),
      );
    };
    // In a quiet moment: it must not hold up the page.
    const quiet = "requestIdleCallback" in window ? requestIdleCallback(view, { timeout: 3000 }) : setTimeout(view, 1500);

    const deepest = new IntersectionObserver(
      (changes) => {
        for (const { isIntersecting, target } of changes) if (isIntersecting) section = furthest(section, target.id);
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    const sections = [...document.querySelectorAll("main > section[id]")];
    const furthest = (a: string | null, b: string) => {
      const at = (id: string | null) => sections.findIndex((s) => s.id === id);
      return at(b) > at(a) ? b : a;
    };
    for (const each of sections) deepest.observe(each);
    const scroll = () => {
      const room = document.documentElement.scrollHeight - innerHeight;
      if (room > 0) scrolled = Math.max(scrolled, scrollY / room);
    };
    const leave = () => {
      // The visitor can have opted out on this very page.
      if (!viewed || left || !mayCount()) return;
      left = true;
      send(leaveHit(path, (performance.now() - start) / 1000, scrolled, section));
    };
    const hide = () => {
      if (document.visibilityState === "hidden") leave();
    };
    const click = (event: MouseEvent) => {
      const what = (event.target as Element | null)?.closest<HTMLElement>("[data-count]")?.dataset.count;
      if ((what === "download" || what === "copy") && mayCount()) send({ name: what, path });
    };
    addEventListener("scroll", scroll, { passive: true });
    document.addEventListener("visibilitychange", hide);
    addEventListener("pagehide", leave);
    document.addEventListener("click", click, { capture: true });
    return () => {
      if ("cancelIdleCallback" in window) cancelIdleCallback(quiet as number);
      else clearTimeout(quiet);
      deepest.disconnect();
      removeEventListener("scroll", scroll);
      document.removeEventListener("visibilitychange", hide);
      removeEventListener("pagehide", leave);
      document.removeEventListener("click", click, { capture: true });
      leave();
    };
  }, [path]);

  return null;
}
