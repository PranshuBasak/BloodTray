"use client";

import { Search } from "lucide-react";
import Image from "next/image";
import { useDeferredValue, useRef, useState } from "react";
import { fetchShot, RowPreview } from "@/components/effects/row-preview";
import { ToolIcon } from "@/components/tool-icon";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { findTools, GROUP_NAMES, GROUPS, type Group, type Tool } from "@/lib/tools";

const byGroup = (tools: readonly Tool[]) => GROUPS.flatMap((group) => tools.filter((tool) => tool.group === group));

/** Every tool in a row, with its page beside the pointer, or under the row where there is only touch. */
export function ToolList({ working, planned }: { working: Tool[]; planned: Tool[] }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<Group | "all">("all");
  const [all, setAll] = useState(false);
  const [near, setNear] = useState<Tool | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const pressed = useRef("");
  const wanted = useDeferredValue(query);
  const found = byGroup(findTools(all ? [...working, ...planned] : working, wanted, group));

  const point = (tool: Tool, i: number) => {
    setNear(tool.working ? tool : null);
    for (const other of [i - 1, i, i + 1, i + 2]) fetchShot(found[other]?.shot);
  };

  return (
    <>
      <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-5">
        <div className="relative w-full sm:w-72">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            aria-label="Find a tool"
            placeholder="Find a tool"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-11 pl-10 text-base"
          />
        </div>
        <fieldset className="flex flex-wrap gap-1">
          <legend className="sr-only">Kind of tool</legend>
          {(["all", ...GROUPS] as const).map((kind) => (
            <label
              key={kind}
              className="relative cursor-pointer rounded-lg px-3.5 py-2.5 text-sm text-muted-foreground transition-colors duration-250 hover:text-foreground has-checked:bg-foreground has-checked:text-background has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            >
              <input type="radio" name="kind" className="sr-only" checked={group === kind} onChange={() => setGroup(kind)} />
              {kind === "all" ? "All" : GROUP_NAMES[kind]}
            </label>
          ))}
        </fieldset>
        {planned.length > 0 && (
          <label className="flex cursor-pointer items-center gap-3 text-sm text-muted-foreground lg:ml-auto">
            <Switch checked={all} onCheckedChange={setAll} aria-label={`Show the ${planned.length} planned tools too`} />
            With the {planned.length} to come
          </label>
        )}
      </div>

      <ul
        ref={list}
        className="mt-8 gap-x-12 md:columns-2"
        onPointerLeave={() => setNear(null)}
        onBlur={() => setNear(null)}
      >
        {found.map((tool, i) => (
          <li key={tool.id} data-tool={tool.id} className="group break-inside-avoid border-t">
            <button
              type="button"
              disabled={!tool.working}
              aria-expanded={open === tool.id}
              className="flex min-h-15 w-full items-center gap-4 py-2.5 text-left enabled:cursor-pointer disabled:text-muted-foreground"
              onPointerEnter={(event) => event.pointerType !== "touch" && point(tool, i)}
              onFocus={(event) => event.currentTarget.matches(":focus-visible") && matchMedia("(hover: hover)").matches && point(tool, i)}
              onPointerDown={(event) => {
                pressed.current = event.pointerType;
              }}
              // A mouse has the picture beside it already. A finger and the keyboard, whose clicks have no
              // count, get it under the row.
              onClick={(event) => {
                if (event.detail === 0 || pressed.current !== "mouse") setOpen(open === tool.id ? null : tool.id);
              }}
            >
              <ToolIcon tool={tool} className="size-5 shrink-0" />
              <span className="shrink-0 font-medium transition-transform duration-250 ease-out group-hover:translate-x-1.5">{tool.title}</span>
              <span className="truncate text-sm text-muted-foreground">{tool.sub}</span>
              <span className="ml-auto shrink-0 text-sm text-muted-foreground max-sm:hidden">
                {tool.working ? GROUP_NAMES[tool.group] : "Soon"}
              </span>
              {!tool.working && <span className="ml-auto shrink-0 text-sm sm:hidden">Soon</span>}
            </button>
            {open === tool.id && tool.shot && (
              <Image src={tool.shot} alt={`The page of ${tool.title} in BloodTray`} width={1000} height={672} unoptimized className="mb-4 w-full rounded-xl border" />
            )}
          </li>
        ))}
      </ul>
      {found.length === 0 && <p className="lead mt-8">No tool with that name yet.</p>}
      <RowPreview tool={near} list={list} />
    </>
  );
}
