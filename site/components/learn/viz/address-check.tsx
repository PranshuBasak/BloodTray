"use client";

import { useId, useState } from "react";
import { Check, X } from "lucide-react";
import { readAddress } from "@/lib/learn/viz/address";
import { VizButton, VizFrame } from "./frame";

const TRY: [string, string][] = [
  ["A normal one", "https://www.youtube.com/watch?v=abc-EFG_ijk&t=5"],
  ["A trick", "https://youtube.com.example.org/watch?v=abc-EFG_ijk"],
  ["Another trick", "https://youtube.com@example.org/watch?v=abc-EFG_ijk"],
  ["A command", "--exec=calc"],
  ["A short", "m.youtube.com/shorts/abc-EFG_ijk?feature=share"],
];

/** What BloodTray's rules make of an address that the learner types. Nothing is fetched. */
export function AddressCheck() {
  const [typed, setTyped] = useState(TRY[0][1]);
  const id = useId();
  const { steps, address } = readAddress(typed);
  return (
    <VizFrame
      title="What is left of an address"
      caption={address ? "Taken. Only the eleven letters of the video come from what you typed. The rest is BloodTray's own." : "Refused. Nothing of it goes any further."}
      controls={TRY.map(([name, text]) => (
        <VizButton key={name} onClick={() => setTyped(text)}>
          {name}
        </VizButton>
      ))}
    >
      <label htmlFor={id} className="text-sm text-muted-foreground">
        Type or change an address. It stays on this page.
      </label>
      <input id={id} value={typed} spellCheck={false} autoComplete="off" onChange={(e) => setTyped(e.target.value)} className="mt-2 w-full rounded-lg border border-border bg-card px-3 py-2 font-mono text-sm outline-none focus:border-primary-ink" />
      <ul className="mt-4 space-y-1.5 text-sm">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-2">
            {s.ok ? <Check className="mt-0.5 size-4 shrink-0 text-good" aria-label="fine" /> : <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="refused" />}
            <span className="min-w-0 break-words">{s.what}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 min-h-10 rounded-lg bg-card px-3 py-2 font-mono text-sm break-all">{address ?? "no address"}</p>
    </VizFrame>
  );
}
