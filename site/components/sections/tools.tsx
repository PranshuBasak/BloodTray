import { ToolIcon } from "@/components/tool-icon";
import { GROUP_NAMES, working } from "@/lib/tools";

export function Tools() {
  return (
    <section id="tools" className="py-24 md:py-36">
      <div className="wide">
        <h2>Every tool.</h2>
        <ul className="mt-14 gap-x-12 md:columns-2">
          {working.map((tool) => (
            <li key={tool.id} data-tool={tool.id} className="flex min-h-15 break-inside-avoid items-center gap-4 border-t py-2.5">
              <ToolIcon tool={tool} />
              <span className="font-medium">{tool.title}</span>
              <span className="truncate text-sm text-muted-foreground">{tool.sub}</span>
              <span className="ml-auto shrink-0 text-sm text-muted-foreground max-sm:hidden">{GROUP_NAMES[tool.group]}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
