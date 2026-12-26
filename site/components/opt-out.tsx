"use client";

import { useSyncExternalStore } from "react";
import { optedOut } from "@/components/metrics";
import { Switch } from "@/components/ui/switch";
import { OPT_OUT } from "@/lib/metrics";

const changed = new Set<() => void>();
const watch = (tell: () => void) => {
  changed.add(tell);
  return () => changed.delete(tell);
};

/** Lets a visitor out of the counting, or in again. */
export function OptOut() {
  const out = useSyncExternalStore(watch, optedOut, () => false);
  return (
    <label className="mt-6 inline-flex cursor-pointer items-center gap-4 rounded-xl border bg-card px-5 py-4">
      <Switch
        checked={!out}
        aria-label="Count my visits"
        onCheckedChange={(on) => {
          try {
            if (on) localStorage.removeItem(OPT_OUT);
            else localStorage.setItem(OPT_OUT, "1");
          } catch {
            // A browser that keeps nothing cannot keep this either.
          }
          for (const tell of changed) tell();
        }}
      />
      <span>
        {out ? "Your visits are not counted." : "Your visits are counted, without your name."}
      </span>
    </label>
  );
}
