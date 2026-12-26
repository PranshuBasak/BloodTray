import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

const PAGES = ["", "/about", "/creator", "/changelog", "/contact", "/privacy", "/terms", "/cookies", "/licences", "/accessibility"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((path) => ({ url: `${site.url}${path}` }));
}
