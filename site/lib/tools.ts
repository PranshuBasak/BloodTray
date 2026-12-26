import data from "@/content/tools.json";

export type Group = "video" | "photo" | "audio" | "utils" | "text" | "time";

export type Tool = {
  id: string;
  title: string;
  sub: string;
  group: Group;
  /** The inside of a 24 by 24 drawing. */
  icon: string;
  working: boolean;
  /** The picture of its page, if it works. */
  shot: string | null;
};

export const GROUPS: readonly Group[] = ["photo", "video", "audio", "utils", "text", "time"];

export const GROUP_NAMES: Record<Group, string> = {
  video: "Video",
  photo: "Images",
  audio: "Audio",
  utils: "Utilities",
  text: "Text",
  time: "Time",
};

const all = data as Tool[];
export const working = all.filter((tool) => tool.working);
export const planned = all.filter((tool) => !tool.working);

export function byGroup(tools: readonly Tool[]): Record<Group, Tool[]> {
  const groups: Record<Group, Tool[]> = { video: [], photo: [], audio: [], utils: [], text: [], time: [] };
  for (const tool of tools) groups[tool.group].push(tool);
  return groups;
}

/** Those of `tools` that are in `group` and have every word of `query` in their name or line. */
export function findTools(tools: readonly Tool[], query: string, group: Group | "all"): Tool[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return tools.filter((tool) => {
    if (group !== "all" && tool.group !== group) return false;
    const text = `${tool.title} ${tool.sub}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
