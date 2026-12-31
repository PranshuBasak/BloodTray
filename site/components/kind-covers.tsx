"use client";

import { useState } from "react";
import { CoverFlow } from "@/components/ui/cover-flow";
import type { Group } from "@/lib/tools";

export type Kind = { group: Group; name: string; count: number; words: string };

const FIRST = 1;

/** The six kinds of tools as covers in 3D, and their names under them. */
export function KindCovers({ kinds }: { kinds: Kind[] }) {
  const [front, setFront] = useState(FIRST);
  const [go, setGo] = useState<{ index: number }>();
  return (
    <>
      <CoverFlow
        aria-label="Six kinds of work"
        items={kinds.map(({ group, name }) => ({
          id: group,
          title: name,
          image: `/shots/kind-${group}.webp`,
          alt: `A page of BloodTray for ${name.toLowerCase()}`,
        }))}
        defaultIndex={FIRST}
        go={go}
        onIndexChange={setFront}
        itemWidth={680}
        itemHeight={534}
        angle={42}
        caption={false}
        controls={false}
        ticks={false}
      />
      <ul className="wide mt-2 grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-6">
        {kinds.map(({ group, name, count, words }, i) => (
          <li key={group}>
            <button
              type="button"
              data-kind={group}
              aria-pressed={i === front}
              onClick={() => setGo({ index: i })}
              className="group h-full w-full cursor-pointer border-t-2 border-border py-4 text-left align-top transition-colors duration-250 hover:border-foreground/40 aria-pressed:border-(--kind)"
              style={{ "--kind": `var(--group-${group})` } as React.CSSProperties}
            >
              <span className="flex justify-between font-medium">
                {name}
                <span className="text-muted-foreground">{count}</span>
              </span>
              <span className="mt-1 block text-sm leading-snug text-muted-foreground">{words}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
