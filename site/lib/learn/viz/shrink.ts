// A test with random input, and the search for the smallest input that still fails.

/** "Clean lines" with a mistake: it only looks at pairs, so of three spaces in a row two are left. */
export const tidyWrong = (text: string) => text.replace(/ {2}/g, " ");
export const tidyRight = (text: string) => text.replace(/ {2,}/g, " ");

/** The rule that holds for any text: there are no two spaces side by side afterwards. */
export const holds = (tidy: (text: string) => string, text: string) => !tidy(text).includes("  ");

/** The same text for the same number, always. */
export function randomText(seed: number): string {
  let a = Math.imul(seed + 1, 0x9e3779b1) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: 6 + Math.floor(next() * 18) }, () => "abcdefg "[Math.floor(next() * 8)]).join("");
}

export type Run = { seed: number; text: string; ok: boolean };

/** Tries one text after the other until one breaks the rule. */
export function search(tidy: (text: string) => string, tries: number, from = 0): Run[] {
  const runs: Run[] = [];
  for (let seed = from; seed < from + tries; seed++) {
    const text = randomText(seed);
    const ok = holds(tidy, text);
    runs.push({ seed, text, ok });
    if (!ok) break;
  }
  return runs;
}

/** Leaves out letter by letter whatever isn't needed for the failure. Each entry fails too. */
export function shrink(tidy: (text: string) => string, text: string): string[] {
  const steps = [text];
  let now = text;
  for (let i = 0; i < now.length; ) {
    const less = now.slice(0, i) + now.slice(i + 1);
    if (!holds(tidy, less)) {
      now = less;
      steps.push(now);
    } else i++;
  }
  return steps;
}
