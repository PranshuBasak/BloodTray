import { GoTrueClient } from "@supabase/auth-js";
import { ADMIN } from "@/lib/consent";
import { BASE, KEY } from "@/lib/track";

/** What public.admin_report answers (supabase/migrations/20261227090000_admin.sql). Totals, and nobody's visit. */
export type Totals = { views: number; downloads: number; visitors: number };
export type Row = { name: string | null; count: number };
export type Report = {
  now: Totals;
  before: Totals | null;
  /** The days of India, as the database names them: 2026-12-27. */
  days: { day: string; views: number; downloads: number }[];
  sources: Row[];
  pages: Row[];
  countries: { name: string | null; visits: number; downloads: number }[];
  devices: Row[];
  versions: Row[];
};

// ───────────── in words ─────────────

export function change(now: number, before: number | undefined): string | null {
  if (!before) return null;
  const percent = Math.round((now / before - 1) * 100);
  return percent === 0 ? "no change" : `${percent > 0 ? "+" : "−"}${Math.abs(percent)} %`;
}

export const per100 = (downloads: number, views: number) => (views ? ((downloads / views) * 100).toFixed(1) : "–");

export function countryName(code: string | null): string {
  try {
    return (code && new Intl.DisplayNames("en", { type: "region", fallback: "none" }).of(code)) || "Unknown";
  } catch {
    return "Unknown"; // Not a country: T1 is Tor.
  }
}

/** Up to two months day by day, and more than that week by week. */
export function bars(days: Report["days"]): { label: string; views: number; downloads: number }[] {
  const name = (day: Date) => day.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  if (days.length <= 62) return days.map(({ day, ...counts }) => ({ label: name(new Date(day)), ...counts }));
  const weeks = new Map<string, { label: string; views: number; downloads: number }>();
  for (const { day, views, downloads } of days) {
    const monday = new Date(day);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const label = `week of ${name(monday)}`;
    const key = monday.toISOString();
    const week = weeks.get(key) ?? { label, views: 0, downloads: 0 };
    weeks.set(key, { label, views: week.views + views, downloads: week.downloads + downloads });
  }
  return [...weeks.values()];
}

// ───────────── signing in, and asking ─────────────

let client: GoTrueClient | undefined;
/** The sign-in, which this browser keeps. Only in a browser. */
export const authClient = () =>
  (client ??= new GoTrueClient({ url: `${BASE}/auth/v1`, headers: { apikey: KEY! }, storageKey: ADMIN, flowType: "pkce" }));

export async function signIn(email: string, password: string): Promise<"in" | "wrong" | "wait" | "failed"> {
  const { error } = await authClient().signInWithPassword({ email, password });
  if (!error) return "in";
  if (error.code === "invalid_credentials" || error.code === "email_not_confirmed") return "wrong";
  return error.code === "over_request_rate_limit" ? "wait" : "failed";
}

/** Has an email sent, with a link that signs in or one that leads to a new password. Whether the address may sign
 * in is not said, as anybody can ask. */
export async function sendMail(what: "link" | "reset", email: string): Promise<"sent" | "limit" | "unsent"> {
  const back = `${location.origin}/admin`;
  const { error } =
    what === "link"
      ? await authClient().signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: back } })
      : await authClient().resetPasswordForEmail(email, { redirectTo: back });
  if (!error || ["otp_disabled", "signup_disabled", "user_not_found"].includes(error.code ?? "")) return "sent";
  return error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit" ? "limit" : "unsent";
}

export async function savePassword(password: string): Promise<"saved" | "same" | "weak" | "failed"> {
  const { error } = await authClient().updateUser({ password });
  if (!error) return "saved";
  return error.code === "same_password" ? "same" : error.code === "weak_password" ? "weak" : "failed";
}

export async function fetchReport(token: string, days: number | null): Promise<Report | "signed-out" | "not-admin" | "failed"> {
  try {
    const answer = await fetch(`${BASE}/rest/v1/rpc/admin_report`, {
      method: "POST",
      headers: { apikey: KEY!, authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ days }),
    });
    if (answer.ok) return (await answer.json()) as Report;
    return answer.status === 401 ? "signed-out" : answer.status === 403 ? "not-admin" : "failed";
  } catch {
    return "failed";
  }
}
