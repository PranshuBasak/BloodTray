import type { Tool } from "@/lib/tools";

/** The icon a tool has in the app, in the colour of its group. */
export function ToolIcon({ tool, className = "size-5" }: { tool: Tool; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      style={{ color: `var(--group-${tool.group})` }}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      // The drawings are the app's own, copied from assets/icons.json.
      dangerouslySetInnerHTML={{ __html: tool.icon }}
    />
  );
}
