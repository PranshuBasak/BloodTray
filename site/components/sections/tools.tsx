import { ToolList } from "@/components/tool-list";
import { planned, working } from "@/lib/tools";

export function Tools() {
  return (
    <section id="tools" className="py-24 md:py-36">
      <div className="wide">
        <h2>Every tool.</h2>
        <ToolList working={working} planned={planned} />
      </div>
    </section>
  );
}
