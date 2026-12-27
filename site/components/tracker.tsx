"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { currentConsent, useConsent } from "@/components/consent";
import { ADMIN, idCookies, idsFrom } from "@/lib/consent";
import { CLICKS, counts, detailsOf, type EventName, hit, labelOf, type Props, send } from "@/lib/track";

function details() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string } };
  return detailsOf({
    url: location.href,
    referrer: document.referrer,
    agent: nav.userAgent,
    languages: nav.languages,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    screen: [screen.width, screen.height],
    viewport: [innerWidth, innerHeight],
    pixelRatio: devicePixelRatio,
    light: matchMedia("(prefers-color-scheme: light)").matches,
    still: matchMedia("(prefers-reduced-motion: reduce)").matches,
    cores: nav.hardwareConcurrency,
    memory: nav.deviceMemory,
    connection: nav.connection?.effectiveType,
    touch: nav.maxTouchPoints > 0,
  });
}

/** The person who runs the site, in the browser that is signed in to /admin. */
function isAdmin(path: string): boolean {
  try {
    return path === "/admin" || localStorage.getItem(ADMIN) !== null;
  } catch {
    return false; // Some browsers keep nothing, and then no sign-in either.
  }
}

function track(name: EventName, path: string, props?: Props) {
  if (!counts || navigator.webdriver || isAdmin(path)) return;
  const source = name === "page_view" ? labelOf(location.href) : undefined;
  if (currentConsent() !== "all") return send(hit(name, path, null, undefined, undefined, source));
  const ids = idsFrom(document.cookie, () => crypto.randomUUID());
  // Each hit gives the session another half an hour.
  for (const each of idCookies(ids, location.protocol === "https:")) document.cookie = each;
  send(hit(name, path, ids, props, ids.fresh ? details() : undefined, source));
}

/** Tells the database about pages, clicks and, after a yes, how long and how far a page was read. */
export function Tracker() {
  const path = usePathname();
  const consent = useConsent();
  const before = useRef(consent);

  // A yes that is given on a page starts the session there. The page itself was counted already.
  useEffect(() => {
    if (before.current === null && consent === "all") track("consent_given", path);
    before.current = consent;
  }, [consent, path]);

  useEffect(() => {
    const start = performance.now();
    let scrolled = 0;
    let section: string | null = null;
    let viewed = false;
    let left = false;
    const view = () => {
      viewed = true;
      track("page_view", path);
    };
    // In a quiet moment: it must not hold up the page.
    const idle = "requestIdleCallback" in window;
    const quiet = idle ? requestIdleCallback(view, { timeout: 3000 }) : setTimeout(view, 1500);

    const sections = [...document.querySelectorAll("main > section[id]")];
    const at = (id: string | null) => sections.findIndex((each) => each.id === id);
    const deepest = new IntersectionObserver(
      (changes) => {
        for (const { isIntersecting, target } of changes) if (isIntersecting && at(target.id) > at(section)) section = target.id;
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const each of sections) deepest.observe(each);
    const scroll = () => {
      const room = document.documentElement.scrollHeight - innerHeight;
      if (room > 0) scrolled = Math.max(scrolled, scrollY / room);
    };
    const leave = () => {
      if (!viewed || left || currentConsent() !== "all") return;
      left = true;
      track("page_leave", path, { seconds: Math.round((performance.now() - start) / 1000), scroll: Math.min(100, Math.round(scrolled * 100)), section });
    };
    const hide = () => {
      if (document.visibilityState === "hidden") leave();
    };
    const click = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest<HTMLElement>("[data-track], a[href^='http']");
      if (!link) return;
      const name = link.dataset.track;
      if (name && CLICKS.includes(name)) track(name as EventName, path, { label: link.textContent?.trim().slice(0, 80) ?? null });
      else if (link instanceof HTMLAnchorElement && link.host !== location.host) track("outbound_link", path, { href: link.href.slice(0, 200) });
    };
    addEventListener("scroll", scroll, { passive: true });
    document.addEventListener("visibilitychange", hide);
    addEventListener("pagehide", leave);
    document.addEventListener("click", click, { capture: true });
    return () => {
      if (idle) cancelIdleCallback(quiet as number);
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
