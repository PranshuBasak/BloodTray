import type { Metadata } from "next";

/** What search engines and shared links are told about one of the smaller pages. */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  return {
    title: `${title} | BloodTray`,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, siteName: "BloodTray", locale: "en", title: `${title} | BloodTray`, description },
  };
}
