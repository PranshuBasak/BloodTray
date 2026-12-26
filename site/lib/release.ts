import data from "@/content/release.json";

/** A published zip of the app. */
export type Release = { version: string; url: string; bytes: number; sha256: string; /** The same zip elsewhere. */ mirror?: string };

/** The one to download, or `null` before the first. */
export const release = data as Release | null;

/** `ready`: a zip can be had. `not-windows`: it can, but is of no use on this computer. */
export function downloadState(offer: Release | null, userAgent: string): "ready" | "not-windows" | "soon" {
  if (!offer) return "soon";
  if (/Windows/i.test(userAgent)) return "ready";
  return /Mac OS|Macintosh|iPhone|iPad|Android|Linux|CrOS/i.test(userAgent) ? "not-windows" : "ready";
}

export const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)}\u00a0MB`;
