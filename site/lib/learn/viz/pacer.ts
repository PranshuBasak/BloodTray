// Holding packets back so that they keep to a speed (`Pacer`, online/native/limiter.cpp).

/** Time that wasn't used is only kept this long, in ms. Else a quiet minute would allow a flood. */
export const BANK = 15;

export type Packet = { at: number; bytes: number };
export type Sent = Packet & { out: number };

/** When each packet goes on, at `mbit` million bits a second. */
export function pace(packets: Packet[], mbit: number): Sent[] {
  const bytesPerMs = (mbit * 1_000_000) / 8 / 1000;
  let due = 0;
  let now = 0;
  return packets.map((p) => {
    now = Math.max(now, p.at);
    due = Math.max(due, now - BANK) + p.bytes / bytesPerMs;
    now = Math.max(now, due);
    return { ...p, out: now };
  });
}

/** A download that sends in bursts: `count` packets of 1500 bytes, ten at once every 20 ms. */
export const burst = (count: number): Packet[] => Array.from({ length: count }, (_, i) => ({ at: Math.floor(i / 10) * 20, bytes: 1500 }));
