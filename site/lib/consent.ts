/** Whether a visitor lets the site record the visit, and the three cookies that go with it. */

export type Consent = "all" | "essential";
export type Ids = { visitor: string; session: string; fresh: boolean };

export const CONSENT = "tl_consent";
export const VISITOR = "tl_vid";
export const SESSION = "tl_sid";
/** Where a browser keeps the sign-in of /admin. Here, so that the tracker can look without loading the rest. */
export const ADMIN = "tl_admin";
const YEAR = 60 * 60 * 24 * 365;
const HALF_HOUR = 60 * 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readCookie(cookies: string, name: string): string | undefined {
  return cookies
    .split("; ")
    .find((each) => each.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

/** What the visitor chose. A browser that asks not to be tracked has chosen, until its owner says otherwise. */
export function consentOf(cookies: string, signs: { dnt: boolean; gpc: boolean }): Consent | null {
  const stored = readCookie(cookies, CONSENT);
  if (stored === "all" || stored === "essential") return stored;
  return signs.dnt || signs.gpc ? "essential" : null;
}

const cookie = (name: string, value: string, seconds: number, secure: boolean) =>
  `${name}=${value}; Max-Age=${seconds}; Path=/; SameSite=Lax${secure ? "; Secure" : ""}`;

export const consentCookie = (choice: Consent, secure: boolean) => cookie(CONSENT, choice, YEAR, secure);

export const idCookies = ({ visitor, session }: Pick<Ids, "visitor" | "session">, secure: boolean) => [
  cookie(VISITOR, visitor, YEAR, secure),
  cookie(SESSION, session, HALF_HOUR, secure),
];

export const forget = [VISITOR, SESSION].map((name) => `${name}=; Max-Age=0; Path=/`);

/** The numbers in the cookies, or new ones. `fresh` says that this is the start of a session. */
export function idsFrom(cookies: string, make: () => string): Ids {
  const visitor = readCookie(cookies, VISITOR);
  const session = readCookie(cookies, SESSION);
  const fresh = !(session && UUID.test(session));
  return { visitor: visitor && UUID.test(visitor) ? visitor : make(), session: fresh ? make() : session, fresh };
}
