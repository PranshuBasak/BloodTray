// Questions that come back: soon if they were wrong, and later each time they are right. Pure, tested in
// learn-review.test.ts. The times are kept with the rest of the progress, in this browser only.
import { moduleOf, type Progress } from "./progress";
import type { Question } from "./quiz";

const DAY = 24 * 60 * 60 * 1000;
/** Days until a question comes back, by how often in a row it was right in a review. */
export const AFTER_DAYS = [0, 1, 3, 7, 21, 60];

export type Turn = { box: number; due: number };
export type Card = { slug: string; id: string; q: Question; step: string };
export type Due = { slug: string; id: string; due: number };

/** The next turn of a question. Wrong starts from the beginning. */
export function nextTurn(before: Turn | undefined, correct: boolean, now: number): Turn {
  const box = correct ? Math.min((before?.box ?? 0) + 1, AFTER_DAYS.length - 1) : 0;
  return { box, due: now + AFTER_DAYS[box] * DAY };
}

const all = (p: Progress): Due[] => Object.entries(p.modules).flatMap(([slug, m]) => Object.entries(m.review ?? {}).map(([id, t]) => ({ slug, id, due: t.due })));

/** What is to be asked at `now`, the longest overdue first. */
export const dueAt = (p: Progress, now: number): Due[] => all(p).filter((d) => d.due <= now).sort((a, b) => a.due - b.due || a.id.localeCompare(b.id));

export const dueNow = (p: Progress): Due[] => (Object.keys(p.modules).length ? dueAt(p, Date.now()) : []);

/** When the next question comes back, if any is waiting. */
export const nextDue = (p: Progress): number | null => all(p).reduce<number | null>((least, d) => (least === null || d.due < least ? d.due : least), null);

/** Remembers how a review went. The answers in the lesson stay as they are. */
export function recordReview(p: Progress, slug: string, id: string, correct: boolean, now = Date.now()): Progress {
  const m = moduleOf(p, slug);
  return { v: 1, modules: { ...p.modules, [slug]: { ...m, review: { ...m.review, [id]: nextTurn(m.review?.[id], correct, now) } } } };
}
