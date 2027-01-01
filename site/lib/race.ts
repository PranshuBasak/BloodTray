// Two programs at the same job, at a time that the visitor sets. Used by the course and by the comparison.

export type Racers = { bloodtray: number; quant: number };

/** How far each is after `ms`, from 0 to 1. */
export function progress({ bloodtray, quant }: Racers, ms: number): Racers {
  const share = (whole: number) => Math.max(0, Math.min(1, ms / whole));
  return { bloodtray: share(bloodtray), quant: share(quant) };
}

/** Who is done first, or null if the two are closer than one run is to the next. */
export function winner({ bloodtray, quant }: Racers): keyof Racers | null {
  const times = quant / bloodtray;
  if (times > 0.95 && times < 1.05) return null;
  return times > 1 ? "bloodtray" : "quant";
}

/** "2.4 times as fast", "39 times as fast", "about the same". */
export function verdict(racers: Racers): string {
  const who = winner(racers);
  if (!who) return "About the same";
  const times = who === "bloodtray" ? racers.quant / racers.bloodtray : racers.bloodtray / racers.quant;
  const name = who === "bloodtray" ? "BloodTray" : "QUANT";
  return times < 1.1 ? `${name} is a little faster` : `${name} is ${times < 10 ? times.toFixed(1) : Math.round(times)} times as fast`;
}

export function timeText(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(ms >= 10_000 ? 1 : 2)} s`;
  return `${ms >= 100 ? Math.round(ms) : ms >= 10 ? ms.toFixed(1) : ms.toFixed(2)} ms`;
}
