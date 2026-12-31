import data from "@/content/learn.json";
import { site } from "@/lib/site";

export type LearnStep = { id: string; title: string };
export type LearnModule = {
  slug: string;
  title: string;
  description: string;
  /** Module number shown as "Module 04"; null for appendices (the decision log). */
  module: number | null;
  hours: number;
  order: number;
  /** In the core path. */
  core: boolean;
  steps: LearnStep[];
  /** Number of inline Checks and of end-of-module Quiz questions. */
  checks: number;
  quizCount: number;
  /** Task ids, in page order. */
  tasks: string[];
};

const modules = data as LearnModule[];


/** `gh:core/text.blood#L12` → the file on GitHub (main branch). */
export function ghUrl(ref: string): string {
  const path = ref.replace(/^gh:/, "").replace(/^\/+/, "");
  return path.endsWith("/") || !/\.[a-z0-9]+(#|$)/i.test(path) ? `${site.source}/tree/main/${path}` : `${site.source}/blob/main/${path}`;
}

export const learnModules = (): LearnModule[] => modules;
export const learnModule = (slug: string) => modules.find((m) => m.slug === slug);
export const learnHref = (slug: string) => `/learn/${slug}`;
export const totalHours = () => modules.reduce((n, m) => n + m.hours, 0);

export function learnNeighbours(slug: string) {
  const i = modules.findIndex((m) => m.slug === slug);
  return { prev: i > 0 ? modules[i - 1] : undefined, next: i >= 0 && i < modules.length - 1 ? modules[i + 1] : undefined };
}

export const moduleLabel = (m: Pick<LearnModule, "module">) => (m.module === null ? "Appendix" : `Module ${String(m.module).padStart(2, "0")}`);
