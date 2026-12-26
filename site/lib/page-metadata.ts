import type { Metadata } from "next";

/** What search engines and shared links are told about one of the smaller pages. */
export function pageMetadata(path: string, title: string, description: string): Metadata {
  return {
    title: `${title} | Traylit`,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, siteName: "Traylit", locale: "en", title: `${title} | Traylit`, description },
  };
}
