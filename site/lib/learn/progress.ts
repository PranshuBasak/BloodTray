// Course progress, kept only in this browser's localStorage. The pure functions below are tested in
// progress.test.ts; the store at the bottom wires them to localStorage and useSyncExternalStore.

export const STORAGE_KEY = "bloodtray-learn-v1";

export type ModuleProgress = {
  step?: string;
  seen: string[];
  answers: Record<string, { correct: boolean; value?: unknown }>;
  best?: number;
  tasks: string[];
  done?: boolean;
  /** When each question that was answered comes back (review.ts). */
  review?: Record<string, { box: number; due: number }>;
  at: number;
};
export type Progress = { v: 1; modules: Record<string, ModuleProgress> };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const areStrings = (x: unknown): x is string[] => Array.isArray(x) && x.every((one) => typeof one === "string");

/** What a file or this browser has kept of one module, or null if it is anything else. */
function readModule(x: unknown): ModuleProgress | null {
  if (!isRecord(x)) return null;
  const { step, seen = [], answers = {}, best, tasks = [], done, review, at = 0 } = x;
  if (step !== undefined && typeof step !== "string") return null;
  if (!areStrings(seen) || !areStrings(tasks) || typeof at !== "number") return null;
  if (!isRecord(answers) || !Object.values(answers).every((a) => isRecord(a) && typeof a.correct === "boolean")) return null;
  if (best !== undefined && !(typeof best === "number" && best >= 0 && best <= 1)) return null;
  if (done !== undefined && typeof done !== "boolean") return null;
  if (review !== undefined && !(isRecord(review) && Object.values(review).every((t) => isRecord(t) && Number.isInteger(t.box) && (t.box as number) >= 0 && typeof t.due === "number"))) return null;
  return {
    ...(step !== undefined && { step }),
    seen,
    answers: answers as ModuleProgress["answers"],
    ...(best !== undefined && { best }),
    tasks,
    ...(done !== undefined && { done }),
    ...(review !== undefined && { review: review as ModuleProgress["review"] }),
    at,
  };
}

export const EMPTY: Progress = Object.freeze({ v: 1, modules: Object.freeze({}) }) as Progress;
const EMPTY_MODULE: ModuleProgress = { seen: [], answers: {}, tasks: [], at: 0 };

/** Parse stored or imported JSON. Anything invalid gives `null` (the caller decides what to do). */
export function parseProgress(raw: string | null | undefined): Progress | null {
  if (!raw) return null;
  try {
    const all: unknown = JSON.parse(raw);
    if (!isRecord(all) || all.v !== 1 || !isRecord(all.modules)) return null;
    const modules: Progress["modules"] = {};
    for (const [slug, one] of Object.entries(all.modules)) {
      const read = readModule(one);
      if (!read) return null;
      modules[slug] = read;
    }
    return { v: 1, modules };
  } catch {
    return null;
  }
}

export const moduleOf = (p: Progress, slug: string): ModuleProgress => p.modules[slug] ?? EMPTY_MODULE;

function update(p: Progress, slug: string, fn: (m: ModuleProgress) => ModuleProgress, now: number): Progress {
  return { v: 1, modules: { ...p.modules, [slug]: { ...fn(moduleOf(p, slug)), at: now } } };
}

export function visitStep(p: Progress, slug: string, stepId: string, now = Date.now()): Progress {
  const m = moduleOf(p, slug);
  if (m.step === stepId && m.seen.includes(stepId)) return p;
  return update(p, slug, (m) => ({ ...m, step: stepId, seen: m.seen.includes(stepId) ? m.seen : [...m.seen, stepId] }), now);
}

export function recordAnswer(p: Progress, slug: string, id: string, value: unknown, correct: boolean, now = Date.now()): Progress {
  return update(
    p,
    slug,
    (m) => {
      const before = m.review?.[id];
      // Once wrong, it stays due until a review: right at the second try only shows a good memory for a minute.
      const turn = correct ? (before ?? { box: 1, due: now + 24 * 60 * 60 * 1000 }) : { box: 0, due: now };
      return { ...m, answers: { ...m.answers, [id]: { value, correct } }, review: { ...m.review, [id]: turn } };
    },
    now,
  );
}

/** Keeps the best quiz score seen so far. */
export function recordScore(p: Progress, slug: string, fraction: number, now = Date.now()): Progress {
  const best = moduleOf(p, slug).best;
  if (best !== undefined && best >= fraction) return p;
  return update(p, slug, (m) => ({ ...m, best: Math.max(0, Math.min(1, fraction)) }), now);
}

export function toggleTask(p: Progress, slug: string, id: string, now = Date.now()): Progress {
  return update(p, slug, (m) => ({ ...m, tasks: m.tasks.includes(id) ? m.tasks.filter((t) => t !== id) : [...m.tasks, id] }), now);
}

export function markDone(p: Progress, slug: string, now = Date.now()): Progress {
  if (moduleOf(p, slug).done) return p;
  return update(p, slug, (m) => ({ ...m, done: true }), now);
}

export function resetModule(p: Progress, slug: string): Progress {
  const modules = { ...p.modules };
  delete modules[slug];
  return { v: 1, modules };
}

/** Share of a module's steps seen, 0..1. */
export function stepShare(p: Progress, slug: string, stepIds: string[]): number {
  if (!stepIds.length) return 0;
  const seen = new Set(moduleOf(p, slug).seen);
  return stepIds.filter((id) => seen.has(id)).length / stepIds.length;
}

/** The module to continue: the most recently touched one that isn't done, else the first not started. */
export function resumeSlug(p: Progress, order: string[]): string {
  const open = order.filter((s) => p.modules[s] && !p.modules[s].done).sort((a, b) => p.modules[b].at - p.modules[a].at);
  return open[0] ?? order.find((s) => !p.modules[s]?.done) ?? order[0];
}

// ---------- browser store ----------

type Listener = () => void;
const listeners = new Set<Listener>();
let cacheRaw: string | null | undefined;
let cacheValue: Progress = EMPTY;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // storage blocked: progress lives only until the tab closes
  }
}

let memoryOnly: Progress | null = null;

export function getProgress(): Progress {
  if (typeof window === "undefined") return EMPTY;
  if (memoryOnly) return memoryOnly;
  const raw = readRaw();
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    cacheValue = parseProgress(raw) ?? EMPTY;
  }
  return cacheValue;
}

export const getServerProgress = () => EMPTY;

export function setProgress(next: Progress) {
  if (next === getProgress()) return;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(STORAGE_KEY, raw);
    cacheRaw = raw;
    cacheValue = next;
  } catch {
    memoryOnly = next;
  }
  for (const l of listeners) l();
}

export function subscribe(l: Listener) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}
