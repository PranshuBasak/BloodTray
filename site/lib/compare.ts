import data from "@/content/compare.json";
import type { Racers } from "@/lib/race";

/** One measured job, in ms. */
export type Timing = Racers & { tool: string; option: string; what: string };
/** The program itself, open and hidden. */
export type AppNumbers = {
  openMs: number;
  workingSetMb: number;
  privateMb: number;
  hiddenWorkingSetMb: number;
  idleOpenPercent: number;
  idleHiddenPercent: number;
  programMb: number;
  folderMb: number;
  downloadMb: number;
};
export type Compare = {
  about: { date: string; processor: string; threads: number; memoryGb: number; rounds: number; quant: string; bloodtray: string };
  app: { bloodtray: AppNumbers; quant: AppNumbers };
  tools: Timing[];
};

export const compare = data as Compare;

/** The timings of the tool `id`, one for each option that was measured. */
export const timingsOf = (id: string) => compare.tools.filter((t) => t.tool === id);
