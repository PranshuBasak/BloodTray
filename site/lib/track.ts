import type { Ids } from "@/lib/consent";

/** What the site tells its database, as on HotTake: that a page was opened, and after "Accept all" by whom. */

export type EventName = "page_view" | "page_leave" | "consent_given" | "download_click" | "copy_link" | "cta_click" | "outbound_link";
export const CLICKS: readonly string[] = ["download_click", "copy_link", "cta_click"];
export type Props = Record<string, string | number | null>;

/** What a browser says about itself. */
export type Glance = {
  url: string;
  referrer: string;
  agent: string;
  languages: readonly string[];
  timezone: string;
  screen: [number, number];
  viewport: [number, number];
  pixelRatio: number;
  light: boolean;
  still: boolean;
  cores: number;
  memory: number | undefined;
  connection: string | undefined;
  touch: boolean;
};
export type Details = Record<string, string | number | boolean | string[]>;

const BROWSERS: [sign: RegExp, name: string][] = [
  [/Edg\w*\/(\d+)/, "Edge"],
  [/(?:OPR|Opera)\/(\d+)/, "Opera"],
  [/SamsungBrowser\/(\d+)/, "Samsung"],
  [/(?:Firefox|FxiOS)\/(\d+)/, "Firefox"],
  [/(?:Chrome|CriOS)\/(\d+)/, "Chrome"],
  [/Version\/(\d+).*Safari/, "Safari"],
];
const SYSTEMS: [sign: RegExp, name: string][] = [
  [/Windows/, "Windows"],
  [/iPhone|iPad/, "iOS"],
  [/Android/, "Android"],
  [/Macintosh|Mac OS/, "macOS"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

export function browserOf(agent: string): { name: string; version: string } {
  for (const [sign, name] of BROWSERS) {
    const found = sign.exec(agent);
    if (found) return { name, version: found[1] };
  }
  return { name: "other", version: "" };
}

export const systemOf = (agent: string) => SYSTEMS.find(([sign]) => sign.test(agent))?.[1] ?? "other";

function hostOf(address: string): string | undefined {
  try {
    return new URL(address).host;
  } catch {
    return undefined;
  }
}

/** The label of the link that brought a visit: ours, or the one that Product Hunt adds. One word, or nothing. */
export function labelOf(address: string): string | undefined {
  const given = new URL(address).searchParams;
  const label = (given.get("utm_source") ?? given.get("ref") ?? "").toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{0,39}$/.test(label) ? label : undefined;
}

/** A visit, described once a session. Of the page's own address only the campaign labels are kept. */
export function detailsOf(at: Glance): Details {
  const url = new URL(at.url);
  const from = hostOf(at.referrer);
  const { name, version } = browserOf(at.agent);
  const details: Details = {};
  if (from && from !== url.host) details.referrer = at.referrer.slice(0, 500);
  for (const label of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]) {
    const value = url.searchParams.get(label);
    if (value) details[label] = value.slice(0, 100);
  }
  const label = labelOf(at.url);
  if (label) details.utm_source ??= label;
  return {
    ...details,
    browser: name,
    browser_version: version,
    os: systemOf(at.agent),
    device_type: /iPad|Tablet|Android(?!.*Mobile)/.test(at.agent) ? "tablet" : /Mobi/.test(at.agent) ? "mobile" : "desktop",
    languages: at.languages.slice(0, 10),
    timezone: at.timezone,
    screen: at.screen.join("x"),
    viewport: at.viewport.join("x"),
    pixel_ratio: Math.round(at.pixelRatio * 100) / 100,
    color_scheme: at.light ? "light" : "dark",
    reduced_motion: at.still,
    cpu_cores: at.cores,
    ...(at.memory && { device_memory: at.memory }),
    ...(at.connection && { connection: at.connection }),
    touch: at.touch,
  };
}

/** One message. Without numbers, which there are only after a yes, it holds what happened, where, and the link's label. */
export function hit(name: EventName, path: string, ids: Ids | null, props?: Props, details?: Details, source?: string) {
  const what = { name, path, ...(source && { source }) };
  if (!ids) return what;
  return { ...what, ...ids, ...(props && { props }), ...(ids.fresh && details && { details }) };
}

/** Where hits go. Both parts are public by design: the key can add a hit and read the releases. */
export const BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const counts = Boolean(BASE && KEY);

export function send(message: ReturnType<typeof hit>): void {
  if (!counts) return;
  // Plain text and the key in the address make it a request that a browser sends without asking the other
  // side first. There would be no time for that when a page is closed.
  void fetch(`${BASE}/rest/v1/rpc/track?apikey=${encodeURIComponent(KEY!)}`, {
    method: "POST",
    keepalive: true,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "content-type": "text/plain" },
    body: JSON.stringify(message),
  }).catch(() => {
    // Counting is never worth an error.
  });
}
