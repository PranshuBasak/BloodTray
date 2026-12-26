"use client";

import { choose, useConsent } from "@/components/consent";
import { Switch } from "@/components/ui/switch";

/** Lets a visitor give the OK, or take it back, at any time. */
export function CookieChoice() {
  const consent = useConsent();
  const on = consent === "all";
  return (
    <label className="mt-6 inline-flex cursor-pointer items-center gap-4 rounded-xl border bg-card px-5 py-4">
      <Switch checked={on} aria-label="Record my visits" onCheckedChange={(yes) => choose(yes ? "all" : "essential")} />
      <span>{on ? "Your visits are recorded." : "Your visits are not recorded, only counted."}</span>
    </label>
  );
}
