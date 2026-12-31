import { AlertTriangle, Lightbulb, Scale } from "lucide-react";
import { cn } from "@/lib/utils";

const KINDS = {
  decision: { icon: Scale, label: "Decision", cls: "border-primary-ink/50 bg-primary-ink/5" },
  tip: { icon: Lightbulb, label: "Tip", cls: "border-good/40 bg-good/5" },
  warn: { icon: AlertTriangle, label: "Watch out", cls: "border-destructive/50 bg-destructive/5" },
} as const;

/** A highlighted aside: a design decision, a tip, or a warning. */
export function Callout({ kind = "tip", title, children }: { kind?: keyof typeof KINDS; title?: string; children: React.ReactNode }) {
  const k = KINDS[kind] ?? KINDS.tip;
  const Icon = k.icon;
  return (
    <aside className={cn("learn-callout my-6 rounded-xl border px-5 py-4", k.cls)}>
      <p className="not-prose mb-1.5 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icon className="size-4 text-primary-ink" aria-hidden /> {title ?? k.label}
      </p>
      <div className="learn-callout-body">{children}</div>
    </aside>
  );
}
