// Finding copies by asking the cheap question first (files/twins.blood).

export const HEAD = 64 * 1024;

export type File = { name: string; size: number; head: string; whole: string };
export type Asked = { size: boolean; head: boolean };
export type Result = { afterSize: string[]; afterHead: string[]; groups: string[][]; read: number };

const alike = (files: File[], key: (f: File) => string) => {
  const by = new Map<string, File[]>();
  for (const f of files) by.set(key(f), [...(by.get(key(f)) ?? []), f]);
  return [...by.values()].filter((g) => g.length > 1);
};

/** Which files are the same, and how many bytes had to be read to know it, with some questions left out. */
export function findCopies(files: File[], asked: Asked): Result {
  let read = 0;
  let groups = asked.size ? alike(files, (f) => String(f.size)) : [files];
  const afterSize = groups.flat().map((f) => f.name);
  if (asked.head) {
    for (const f of groups.flat()) read += Math.min(f.size, HEAD);
    groups = groups.flatMap((g) => alike(g, (f) => f.head));
  }
  const afterHead = groups.flat().map((f) => f.name);
  // A file that ends within its head has been read as a whole already.
  for (const f of groups.flat()) if (!(asked.head && f.size <= HEAD)) read += f.size;
  groups = groups.flatMap((g) => alike(g, (f) => `${f.size} ${f.whole}`));
  return { afterSize, afterHead, groups: groups.map((g) => g.map((f) => f.name)), read };
}

const MB = 1024 * 1024;
export const FILES: File[] = [
  { name: "holiday.mp4", size: 900 * MB, head: "a", whole: "a" },
  { name: "holiday (2).mp4", size: 900 * MB, head: "a", whole: "a" },
  { name: "match.mp4", size: 900 * MB, head: "b", whole: "b" },
  { name: "lesson.mp4", size: 640 * MB, head: "c", whole: "c" },
  { name: "sea.jpg", size: 4 * MB, head: "d", whole: "d" },
  { name: "sea copy.jpg", size: 4 * MB, head: "d", whole: "d" },
  { name: "sky.jpg", size: 3 * MB, head: "e", whole: "e" },
  { name: "log-a.txt", size: 12 * MB, head: "f", whole: "f" },
  { name: "log-b.txt", size: 12 * MB, head: "f", whole: "g" },
  { name: "backup.zip", size: 2100 * MB, head: "h", whole: "h" },
];
