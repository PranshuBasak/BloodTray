"use client";

import { useCallback, useMemo, useState } from "react";
import { HOLDS, LINE, SIZE, turn } from "@/lib/learn/viz/cache";
import { Choice, Fact, StepControls, VizFrame } from "./frame";

const TILES = ["1", "2", "4", "8", "12", "24"] as const;
const AT_ONCE = 12;

/** Turning a picture in tiles, with a cache that really forgets. */
export function CacheWalk() {
  const [tile, setTile] = useState<(typeof TILES)[number]>("24");
  const [index, setIndex] = useState(SIZE * 2);
  const walk = useMemo(() => turn(Number(tile)), [tile]);
  const count = Math.ceil(walk.order.length / AT_ONCE) + 1;
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(count - 1, i))), [count]);
  const done = walk.order.slice(0, index * AT_ONCE);
  const waited = done.filter((p) => walk.missed.has(p)).length;
  const fewest = (2 * SIZE * SIZE) / LINE;
  return (
    <VizFrame
      title="Turning a picture, square by square"
      caption={
        tile === "24"
          ? `The whole picture as one tile. By the time a piece of memory is needed again, the cache has long forgotten it: ${walk.misses} waits.`
          : `Tiles of ${tile}: ${walk.misses} waits. ${walk.misses === fewest ? "Fewer isn't possible, as each piece has to come once." : `The fewest possible are ${fewest}, as each piece has to come once.`}`
      }
      controls={
        <div className="flex w-full flex-col gap-2.5">
          <Choice label="Size of a tile" value={tile} options={TILES.map((t) => [t, t === "24" ? "no tiles" : `${t} × ${t}`] as const)} onChange={(t) => (setTile(t), setIndex(count - 1))} />
          <StepControls index={index} count={count} onChange={go} interval={90} />
        </div>
      }
    >
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-52 shrink-0 rounded-lg bg-card" role="img" aria-label={`${waited} of ${done.length} pixels had to wait for memory`}>
          {done.map((p) => (
            <rect key={p} x={(p % SIZE) + 0.06} y={Math.floor(p / SIZE) + 0.06} width={0.88} height={0.88} fill={walk.missed.has(p) ? "var(--primary-ink)" : "var(--good)"} opacity={walk.missed.has(p) ? 1 : 0.55} />
          ))}
        </svg>
        <div className="flex w-full flex-col gap-2">
          <Fact name="Had to wait (red)">{waited} pixels</Fact>
          <Fact name="Already there (green)">{done.length - waited} pixels</Fact>
          <p className="text-xs text-muted-foreground">
            This little cache holds {HOLDS} pieces of {LINE} pixels. A real one works the same way, with thousands of pieces.
          </p>
        </div>
      </div>
    </VizFrame>
  );
}
