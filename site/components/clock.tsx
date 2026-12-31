"use client";

import { useSyncExternalStore } from "react";

function subscribe(changed: () => void) {
  // The page's scripts have come. See LIVE in app/layout.tsx.
  Object.assign(window, { bloodtray: true });
  document.documentElement.classList.add("live");
  const timer = setInterval(changed, 5_000);
  return () => clearInterval(timer);
}

const minute = () => Math.floor(Date.now() / 60_000);
const none = () => null;

/** The visitor's own time and date, as the Windows taskbar shows them. */
export function Clock() {
  const now = useSyncExternalStore(subscribe, minute, none);
  if (now === null) return <span className="h-8 w-16" />;
  const date = new Date(now * 60_000);
  return (
    <time dateTime={date.toISOString()} className="text-right text-xs leading-4">
      <span className="block">{date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
      <span className="block text-muted-foreground max-sm:hidden">{date.toLocaleDateString()}</span>
    </time>
  );
}
