"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, Check, Clock, Download, History, Star, Trash2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { EMPTY, moduleOf, parseProgress, resumeSlug, stepShare } from "@/lib/learn/progress";
import { moduleLabel, type LearnModule } from "@/lib/learn/course";
import { dueNow } from "@/lib/learn/review";
import { useProgress } from "./use-progress";

export function CourseMap({ modules, hours }: { modules: LearnModule[]; hours: number }) {
  const [progress, change] = useProgress();
  const [coreOnly, setCoreOnly] = useState(false);
  const [note, setNote] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const order = modules.filter((m) => m.module !== null).map((m) => m.slug);
  const started = Object.keys(progress.modules).length > 0;
  const resume = modules.find((m) => m.slug === resumeSlug(progress, order));
  const resumeStep = resume && moduleOf(progress, resume.slug).step;
  const numbered = modules.filter((m) => m.module !== null);
  const done = numbered.filter((m) => moduleOf(progress, m.slug).done).length;
  const doneHours = modules.filter((m) => moduleOf(progress, m.slug).done).reduce((n, m) => n + m.hours, 0);
  const coreHours = modules.filter((m) => m.core).reduce((n, m) => n + m.hours, 0);
  const shown = coreOnly ? modules.filter((m) => m.core) : modules;

  const due = dueNow(progress).length;

  const exportProgress = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "bloodtray-learn-progress.json" });
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importProgress = async (f: File | undefined) => {
    if (!f) return;
    const parsed = parseProgress(await f.text());
    if (!parsed) return setNote("That file isn't saved course progress.");
    change(() => parsed);
    setNote("Progress imported.");
  };

  return (
    <div className="mt-10">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {resume && (
          <Link
            href={`/learn/${resume.slug}${resumeStep ? `#${resumeStep}` : ""}`}
            className="group rounded-xl border border-primary bg-gradient-to-br from-primary/25 to-transparent p-6 transition-colors hover:border-primary-ink"
          >
            <p className="learn-eyebrow">{started ? "Continue" : "Start here"}</p>
            <p className="mt-2 text-2xl font-semibold">
              {moduleLabel(resume)} · {resume.title}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{resume.description}</p>
            <span className="mt-4 inline-flex items-center gap-2 font-semibold text-primary-ink">
              {started ? "Pick up where you left off" : "Begin the course"}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </span>
          </Link>
        )}
        <div className="rounded-xl border border-border bg-card p-6">
          <p className="learn-eyebrow">Your progress</p>
          <p className="mt-2 text-2xl font-semibold">
            {done} / {numbered.length} modules
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-good transition-[width]" style={{ width: `${(doneHours / hours) * 100}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {doneHours} of about {hours} hours. The core path is {coreHours} hours.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <button type="button" onClick={exportProgress} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 hover:border-primary-ink">
              <Download className="size-3.5" aria-hidden /> Export
            </button>
            <button type="button" onClick={() => file.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 hover:border-primary-ink">
              <Upload className="size-3.5" aria-hidden /> Import
            </button>
            <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => importProgress(e.target.files?.[0])} />
            <button
              type="button"
              disabled={!started}
              onClick={() => window.confirm("Forget all course progress saved in this browser?") && change(() => EMPTY)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 hover:border-destructive/60 disabled:opacity-40"
            >
              <Trash2 className="size-3.5" aria-hidden /> Reset all
            </button>
          </div>
          <Link href="/learn/review" className="mt-4 flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm hover:border-primary-ink">
            <History className="size-4 text-primary-ink" aria-hidden />
            {due ? `Review ${due} question${due === 1 ? "" : "s"}` : "Review: nothing is due"}
            <ArrowRight className="ml-auto size-4" aria-hidden />
          </Link>
          {note && (
            <p role="status" className="mt-2 text-xs text-muted-foreground">
              {note}
            </p>
          )}
        </div>
      </div>

      <div className="mt-12 flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-2xl font-semibold">Modules</h2>
        <button
          type="button"
          aria-pressed={coreOnly}
          onClick={() => setCoreOnly((c) => !c)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold",
            coreOnly ? "border-primary-ink bg-primary-ink/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground",
          )}
        >
          <Star className="size-3.5" aria-hidden /> Core path only ({coreHours} h)
        </button>
      </div>

      <ol className="mt-5 grid gap-3 sm:grid-cols-2">
        {shown.map((m) => {
          const mp = moduleOf(progress, m.slug);
          const share = stepShare(progress, m.slug, m.steps.map((s) => s.id));
          return (
            <li key={m.slug}>
              <Link
                href={`/learn/${m.slug}`}
                className={cn(
                  "group flex h-full flex-col rounded-xl border p-5 transition-colors",
                  mp.done ? "border-good/40 bg-good/5 hover:border-good/70" : "border-border bg-card hover:border-primary-ink",
                )}
              >
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-semibold">{moduleLabel(m)}</span>
                  {m.core && (
                    <span className="inline-flex items-center gap-1 text-primary-ink">
                      <Star className="size-3" aria-hidden /> core
                    </span>
                  )}
                  <span className="ml-auto inline-flex items-center gap-1">
                    <Clock className="size-3" aria-hidden /> {m.hours} h
                  </span>
                </div>
                <p className="mt-2 text-lg font-semibold">{m.title}</p>
                <p className="mt-1 line-clamp-2 flex-1 text-sm text-muted-foreground">{m.description}</p>
                <div className="mt-4 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                    <div className={cn("h-full rounded-full", mp.done ? "bg-good" : "bg-primary-ink")} style={{ width: `${(mp.done ? 1 : share) * 100}%` }} />
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {mp.done ? (
                      <span className="inline-flex items-center gap-1 text-good">
                        <Check className="size-3.5" aria-hidden /> done
                      </span>
                    ) : (
                      `${Math.round(share * 100)}%`
                    )}
                  </span>
                  {mp.best !== undefined && <span className="text-xs text-muted-foreground">quiz {Math.round(mp.best * 100)}%</span>}
                </div>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
