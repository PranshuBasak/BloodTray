// The queue between Windows and Blood (host/native/host.cpp, push_event). The real one holds 256.

export const ROOM = 6;

export type Kind = "click" | "drop" | "hotkey" | "answer";
export type Event = { n: number; kind: Kind };
export type Queue = { waiting: Event[]; lost: Event[]; taken: Event[]; next: number };

export const EMPTY_QUEUE: Queue = { waiting: [], lost: [], taken: [], next: 1 };

/** Windows reports something. If that is one too many, the oldest goes, but never the answer of a dialog. */
export function push(q: Queue, kind: Kind, room = ROOM): Queue {
  const waiting = [...q.waiting, { n: q.next, kind }];
  const lost = [...q.lost];
  if (waiting.length > room) {
    const at = waiting.findIndex((e) => e.kind !== "answer");
    if (at >= 0) lost.push(...waiting.splice(at, 1));
  }
  return { ...q, waiting, lost, next: q.next + 1 };
}

/** The app has a moment and takes the first. */
export function take(q: Queue): Queue {
  if (!q.waiting.length) return q;
  return { ...q, waiting: q.waiting.slice(1), taken: [...q.taken, q.waiting[0]] };
}
