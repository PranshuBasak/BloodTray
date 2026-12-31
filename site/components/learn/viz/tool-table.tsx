import how from "@/content/how.json";
import { ToolIcon } from "@/components/tool-icon";
import { ghUrl } from "@/lib/learn/course";
import { byGroup, GROUP_NAMES, GROUPS, working } from "@/lib/tools";

export type How = { use: string; how: string; files: string[] };
export const HOW = how as Record<string, How>;

/** Every tool: how it works and where its code is. */
export function ToolTable() {
  const groups = byGroup(working);
  return (
    <div className="not-prose space-y-10">
      {GROUPS.map((group) => (
        <section key={group}>
          <h3 className="mb-3 text-xl font-semibold text-foreground">{GROUP_NAMES[group]}</h3>
          <ul>
            {groups[group].map((tool) => (
              <li key={tool.id} id={tool.id} className="border-t border-border py-4">
                <p className="flex items-center gap-2.5 font-semibold text-foreground">
                  <ToolIcon tool={tool} className="size-4.5 shrink-0" /> {tool.title}
                </p>
                <p className="mt-1.5 text-[0.95rem] leading-relaxed text-muted-foreground">{HOW[tool.id].how}</p>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs">
                  {HOW[tool.id].files.map((file) => (
                    <a key={file} href={ghUrl(`gh:${file}`)} target="_blank" rel="noopener noreferrer" className="py-1 text-primary-ink underline underline-offset-4">
                      {file}
                    </a>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
