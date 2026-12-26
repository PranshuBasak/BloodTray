/** What the site counts. Nothing here names a person: no address, no identifier, no exact version, and
 * no part of an address beyond its path. */

/** What can be seen of a visit without storing or asking anything. */
export type Glance = {
  url: string;
  referrer: string;
  agent: string;
  language: string;
  timeZone: string;
  width: number;
  touch: boolean;
};

export type ViewHit = {
  name: "view";
  path: string;
  /** Whether the visitor came from outside, which makes it a new visit. */
  entry: boolean;
  referrer?: string;
  source?: string;
  browser: string;
  system: string;
  device: "computer" | "phone" | "tablet";
  language: string;
  zone: string;
  width: number;
};
export type LeaveHit = { name: "leave"; path: string; seconds: number; scroll: number; section?: string };
export type ClickHit = { name: "download" | "copy"; path: string };
export type Hit = ViewHit | LeaveHit | ClickHit;

const first = (text: string, table: readonly (readonly [RegExp, string])[]) => table.find(([sign]) => sign.test(text))?.[1] ?? "other";

export const browserOf = (agent: string) =>
  first(agent, [[/Edg/, "Edge"], [/OPR|Opera/, "Opera"], [/SamsungBrowser/, "Samsung"], [/Firefox|FxiOS/, "Firefox"], [/Chrome|CriOS/, "Chrome"], [/Safari/, "Safari"]]);

export const systemOf = (agent: string) =>
  first(agent, [[/Windows/, "Windows"], [/iPhone|iPad/, "iOS"], [/Android/, "Android"], [/Macintosh|Mac OS/, "macOS"], [/CrOS/, "ChromeOS"], [/Linux/, "Linux"]]);

function hostOf(address: string): string | undefined {
  try {
    return new URL(address).host || undefined;
  } catch {
    return undefined;
  }
}

export function viewHit(at: Glance): ViewHit {
  const url = new URL(at.url);
  const from = hostOf(at.referrer);
  const entry = from !== url.host;
  const source = url.searchParams.get("utm_source")?.slice(0, 40);
  const small = Math.min(at.width, 4000);
  return {
    name: "view",
    path: url.pathname.slice(0, 100),
    entry,
    ...(entry && from && { referrer: from.slice(0, 100) }),
    ...(source && { source }),
    browser: browserOf(at.agent),
    system: systemOf(at.agent),
    device: !at.touch ? "computer" : small < 700 ? "phone" : /iPad|Android/.test(at.agent) ? "tablet" : "computer",
    language: at.language.slice(0, 2).toLowerCase(),
    zone: at.timeZone.slice(0, 40),
    // To the hundred, as an exact size helps to tell people apart.
    width: Math.floor(small / 100) * 100,
  };
}

export function leaveHit(path: string, seconds: number, scrolled: number, section: string | null): LeaveHit {
  return {
    name: "leave",
    path: path.slice(0, 100),
    seconds: Math.min(3600, Math.round(seconds)),
    scroll: Math.min(100, Math.round(scrolled * 10) * 10),
    ...(section && { section }),
  };
}

/** Whether this browser's visits are counted at all. */
export function MAY_COUNT(signs: { doNotTrack: string | null; globalPrivacyControl?: boolean; webdriver: boolean; optedOut: boolean }): boolean {
  return signs.doNotTrack !== "1" && !signs.globalPrivacyControl && !signs.webdriver && !signs.optedOut;
}

/** Where hits go: a function of a Supabase database that can only add. Both parts are public by design. */
const URL_ = process.env.NEXT_PUBLIC_METRICS_URL;
const KEY = process.env.NEXT_PUBLIC_METRICS_KEY;
export const counts = Boolean(URL_ && KEY);

/** The note that a visitor does not want to be counted, the only thing the site ever keeps in a browser. */
export const OPT_OUT = "traylit-do-not-count";

export function send(hit: Hit): void {
  if (!counts) return;
  // Plain text and the key in the address make it a request that a browser sends without asking the other
  // side first. There would be no time for that when a page is closed.
  void fetch(`${URL_}/rest/v1/rpc/traylit_hit?apikey=${encodeURIComponent(KEY!)}`, {
    method: "POST",
    keepalive: true,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "content-type": "text/plain" },
    body: JSON.stringify(hit),
  }).catch(() => {
    // Counting is never worth an error.
  });
}
