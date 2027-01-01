import type { MetadataRoute } from "next";
import { learnModules } from "@/lib/learn/course";
import { site } from "@/lib/site";

const PAGES = ["", "/compare", "/learn", "/learn/review", ...learnModules().map((m) => `/learn/${m.slug}`), "/about", "/creator", "/changelog", "/contact", "/privacy", "/terms", "/cookies", "/licences", "/accessibility"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((path) => ({ url: `${site.url}${path}` }));
}
