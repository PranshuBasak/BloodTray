"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { DragRace } from "@/components/drag-race";
import { ToolIcon } from "@/components/tool-icon";
import { ImageCompare } from "@/components/ui/image-compare";
import { Input } from "@/components/ui/input";
import type { Timing } from "@/lib/compare";
import { timeText } from "@/lib/race";
import { findTools, GROUP_NAMES, GROUPS, type Tool } from "@/lib/tools";
import { cn } from "@/lib/utils";

const FIRST = "blur";

function shot(src: string, alt: string) {
  return <Image src={src} alt={alt} width={1000} height={672} unoptimized draggable={false} className="block h-auto w-full" />;
}

/** One tool of both apps: their pages to drag over each other, their times, and how BloodTray's works. */
export function ToolCompare({ tools, timings, how }: { tools: Tool[]; timings: Timing[]; how: Record<string, { use: string; how: string }> }) {
  const [id, setId] = useState(FIRST);
  const [query, setQuery] = useState("");
  const [option, setOption] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const tool = tools.find((t) => t.id === id) ?? tools[0];
  const found = findTools(tools, query, "all");
  const own = timings.filter((t) => t.tool === tool.id);
  const timing = own[Math.min(option, own.length - 1)];

  // The address names the tool, so that a comparison can be sent to somebody.
  useEffect(() => {
    const read = () => {
      const wanted = window.location.hash.slice(1);
      if (tools.some((t) => t.id === wanted)) {
        setId(wanted);
        setOption(0);
      }
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [tools]);

  const choose = (next: string) => {
    setId(next);
    setOption(0);
    history.replaceState(null, "", `#${next}`);
    // Where the list is above the comparison, that has to come into view.
    if (matchMedia("(max-width: 63.99rem)").matches) panel.current?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div>
        <div className="relative">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" aria-label="Find a tool" placeholder="Find a tool" value={query} onChange={(e) => setQuery(e.target.value)} className="h-11 pl-10 text-base" />
        </div>
        <div className="mt-3 max-h-64 overflow-y-auto overscroll-contain pr-2 lg:max-h-[46rem]" tabIndex={0} role="region" aria-label="The tools">
          {GROUPS.map((group) => {
            const list = found.filter((t) => t.group === group);
            if (list.length === 0) return null;
            return (
              <div key={group} className="mt-5 first:mt-2">
                <p className="px-3 text-sm text-muted-foreground">{GROUP_NAMES[group]}</p>
                <ul className="mt-1">
                  {list.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        aria-pressed={t.id === tool.id}
                        onClick={() => choose(t.id)}
                        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-[0.9375rem] transition-colors duration-150 hover:bg-secondary aria-pressed:bg-foreground aria-pressed:text-background"
                      >
                        <ToolIcon tool={t} className="size-4.5 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {found.length === 0 && <p className="mt-5 px-3 text-muted-foreground">No tool with that name.</p>}
        </div>
      </div>

      <div ref={panel} className="min-w-0 scroll-mt-4">
        <h3 className="mb-5">{tool.title}</h3>
        <ImageCompare
          key={tool.id}
          before={shot(`/quant/${tool.id}.webp`, `The page of ${tool.title} in QUANT`)}
          after={shot(tool.shot ?? "", `The page of ${tool.title} in BloodTray`)}
          tags={["QUANT", "BloodTray"]}
          low
          label={`${tool.title}: drag to see QUANT on the left and BloodTray on the right`}
          className="rounded-xl border"
        />
        <div className="mt-10 grid gap-x-12 gap-y-10 xl:grid-cols-2">
          <div>
            <h4 className="mb-5 font-semibold">How long it takes</h4>
            {timing ? (
              <>
                {own.length > 1 && (
                  <div className="mb-5 flex flex-wrap gap-1.5">
                    {own.map((t, i) => (
                      <button
                        key={t.option}
                        type="button"
                        aria-pressed={i === option}
                        onClick={() => setOption(i)}
                        className="cursor-pointer rounded-lg border px-3 py-2 text-sm text-muted-foreground hover:text-foreground aria-pressed:border-primary-ink aria-pressed:text-foreground"
                      >
                        {t.option}
                      </button>
                    ))}
                  </div>
                )}
                <DragRace key={`${timing.tool} ${timing.option}`} racers={timing} what={timing.what} />
              </>
            ) : (
              <p className="text-muted-foreground">
                Not measured. This tool waits for something else: your internet, your phone, a microphone, or you. A
                stopwatch would say nothing about the program.
              </p>
            )}
          </div>
          <div>
            <h4 className="mb-5 font-semibold">How it works in BloodTray</h4>
            <p className="leading-relaxed text-foreground/85">{how[tool.id].how}</p>
            <p className="mt-4">
              <a href={`/learn/tools#${tool.id}`} className="underline decoration-primary-ink underline-offset-4 hover:text-primary-ink">
                See its code
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** All measured times in one table. */
export function AllTimes({ timings, names }: { timings: Timing[]; names: Record<string, string> }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="All measured times">
      <table className="w-full min-w-[40rem] text-left text-[0.9375rem]">
        <thead>
          <tr className="border-b text-muted-foreground">
            <th className="py-3 pr-6 font-medium">Tool</th>
            <th className="py-3 pr-6 font-medium">What was done</th>
            <th className="py-3 pr-6 text-right font-medium">BloodTray</th>
            <th className="py-3 pr-6 text-right font-medium">QUANT</th>
            <th className="py-3 text-right font-medium">QUANT / BloodTray</th>
          </tr>
        </thead>
        <tbody>
          {timings.map((t) => {
            const times = t.quant / t.bloodtray;
            return (
              <tr key={`${t.tool} ${t.option}`} className="border-b">
                <td className="py-2.5 pr-6 font-medium">{names[t.tool]}</td>
                <td className="py-2.5 pr-6 text-muted-foreground">{t.what}</td>
                <td className="py-2.5 pr-6 text-right whitespace-nowrap">{timeText(t.bloodtray)}</td>
                <td className="py-2.5 pr-6 text-right whitespace-nowrap">{timeText(t.quant)}</td>
                <td className={cn("py-2.5 text-right", times > 1.05 ? "text-foreground" : "text-muted-foreground")}>{times.toFixed(times < 10 ? 2 : 0)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
