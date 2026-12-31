"use client";

import { useSyncExternalStore } from "react";
import { Mark } from "@/components/mark";
import { Button } from "@/components/ui/button";
import { type Consent, consentCookie, consentOf, forget } from "@/lib/consent";
import { counts } from "@/lib/track";

const watchers = new Set<() => void>();
const watch = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};

/** The choice as the browser has it now. */
export function currentConsent(): Consent | null {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return consentOf(document.cookie, { dnt: nav.doNotTrack === "1", gpc: nav.globalPrivacyControl === true });
}

export function choose(choice: Consent): void {
  document.cookie = consentCookie(choice, location.protocol === "https:");
  if (choice === "essential") for (const gone of forget) document.cookie = gone;
  for (const tell of watchers) tell();
}

/** `undefined` until the page runs in a browser, `null` until the visitor chooses. */
export const useConsent = () => useSyncExternalStore<Consent | null | undefined>(watch, currentConsent, () => undefined);

/** The question, as a notification beside the clock. Both answers are as easy to give. */
export function ConsentNote() {
  const consent = useConsent();
  if (!counts || consent !== null) return null;
  return (
    <section
      aria-label="Cookie choice"
      className="note fixed right-3 bottom-[calc(var(--bar)+0.75rem)] z-50 w-[min(23.5rem,calc(100vw-1.5rem))] rounded-xl border bg-card p-5 shadow-2xl"
    >
      <p className="flex items-center gap-2.5 text-sm font-semibold">
        <Mark className="size-4 text-primary" />
        May BloodTray remember your visit?
      </p>
      <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
        With your OK, this website records your visits: pages, device, IP address and country. It helps me see who finds
        BloodTray and how. No ads, nothing sold.{" "}
        <a href="/privacy#with-yes" className="text-foreground underline decoration-primary-ink underline-offset-4 hover:text-primary-ink">
          What exactly
        </a>
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Button variant="secondary" className="h-10 font-semibold" onClick={() => choose("essential")}>
          Essential only
        </Button>
        <Button variant="secondary" className="h-10 font-semibold" onClick={() => choose("all")}>
          Accept all
        </Button>
      </div>
    </section>
  );
}
