// How a program that waits hears of things: it looks every so often, or it is woken (`poll_for`, app/main.blood).

/** When something happens in the ten seconds of the drawing, in milliseconds. */
export const HAPPENS = [730, 2_410, 5_180, 8_890];
export const SPAN = 10_000;

export type Waiting = { looks: number[]; seen: { at: number; noticed: number }[]; worst: number };

export function wait(every: number, woken: boolean, happens: readonly number[] = HAPPENS, span = SPAN): Waiting {
  const looks: number[] = [];
  const seen: Waiting["seen"] = [];
  const left = [...happens];
  let now = 0;
  while (now + every <= span || (woken && left.length)) {
    const next = left.length ? left[0] : Infinity;
    now = woken ? Math.min(now + every, next) : now + every;
    if (now > span) break;
    looks.push(now);
    while (left.length && left[0] <= now) seen.push({ at: left.shift()!, noticed: now });
  }
  return { looks, seen, worst: Math.max(0, ...seen.map((s) => s.noticed - s.at)) };
}
