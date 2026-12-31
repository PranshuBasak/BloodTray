import { describe, expect, test } from "vitest";
import { type Consent, consentCookie, consentOf, idCookies, idsFrom, readCookie } from "@/lib/consent";
import { browserOf, detailsOf, type Glance, hit, labelOf, systemOf } from "@/lib/track";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const glance: Glance = {
  url: "https://bloodtray.pranshubasak.site/about?utm_source=reddit&utm_campaign=launch&token=secret#why",
  referrer: "https://www.reddit.com/r/windows/comments/abc",
  agent: CHROME,
  languages: ["en-IN", "hi"],
  timezone: "Asia/Kolkata",
  screen: [1920, 1080],
  viewport: [1536, 730],
  pixelRatio: 1.25,
  light: false,
  still: false,
  cores: 12,
  memory: 8,
  connection: "4g",
  touch: false,
};
const V = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";

describe("without a yes", () => {
  test("a hit is the name of what happened and the page, and nothing else", () => {
    expect(hit("page_view", "/about", null, { label: "x" }, detailsOf(glance))).toEqual({ name: "page_view", path: "/about" });
  });

  test("the label of the link goes along, and nothing else does", () => {
    expect(hit("page_view", "/", null, { label: "x" }, detailsOf(glance), "reddit")).toEqual({ name: "page_view", path: "/", source: "reddit" });
  });
});

describe("the label of a link", () => {
  test.each([
    ["?utm_source=LinkedIn&utm_campaign=launch", "linkedin"],
    ["?ref=producthunt", "producthunt"],
    ["?utm_source=x&ref=producthunt", "x"],
    ["?utm_source=me@mail.com", undefined],
    [`?utm_source=${"a".repeat(41)}`, undefined],
    ["", undefined],
  ])("in %s", (query, label) => expect(labelOf(`https://bloodtray.pranshubasak.site/${query}`)).toBe(label));

  test("a ref label is the session's source too, so that a visit is not counted twice", () => {
    expect(detailsOf({ ...glance, url: "https://bloodtray.pranshubasak.site/?ref=producthunt" }).utm_source).toBe("producthunt");
  });
});

describe("with a yes", () => {
  test("the first hit of a session describes the visit", () => {
    const sent = hit("page_view", "/about", { visitor: V, session: S, fresh: true }, undefined, detailsOf(glance));
    expect(sent).toEqual({
      name: "page_view",
      path: "/about",
      visitor: V,
      session: S,
      fresh: true,
      details: {
        referrer: "https://www.reddit.com/r/windows/comments/abc",
        utm_source: "reddit",
        utm_campaign: "launch",
        browser: "Chrome",
        browser_version: "143",
        os: "Windows",
        device_type: "desktop",
        languages: ["en-IN", "hi"],
        timezone: "Asia/Kolkata",
        screen: "1920x1080",
        viewport: "1536x730",
        pixel_ratio: 1.25,
        color_scheme: "dark",
        reduced_motion: false,
        cpu_cores: 12,
        device_memory: 8,
        connection: "4g",
        touch: false,
      },
    });
    expect(JSON.stringify(sent)).not.toContain("secret");
  });

  test("later ones do not repeat it", () => {
    const sent = hit("page_leave", "/", { visitor: V, session: S, fresh: false }, { seconds: 12 }, detailsOf(glance));
    expect(sent).toEqual({ name: "page_leave", path: "/", visitor: V, session: S, fresh: false, props: { seconds: 12 } });
  });

  test("the site itself is no referrer", () => {
    expect(detailsOf({ ...glance, referrer: "https://bloodtray.pranshubasak.site/" })).not.toHaveProperty("referrer");
  });
});

describe("the choice", () => {
  const signs = { dnt: false, gpc: false };
  test.each<[string, typeof signs, Consent | null]>([
    ["", signs, null],
    ["tl_consent=all", signs, "all"],
    ["a=b; tl_consent=essential", signs, "essential"],
    ["tl_consent=anything", signs, null],
    ["", { dnt: true, gpc: false }, "essential"],
    ["", { dnt: false, gpc: true }, "essential"],
    ["tl_consent=all", { dnt: true, gpc: true }, "all"],
  ])("cookies %j with %o mean %j", (cookies, given, meant) => expect(consentOf(cookies, given)).toBe(meant));

  test("it is kept for a year, for this site only", () => {
    expect(consentCookie("all", true)).toBe("tl_consent=all; Max-Age=31536000; Path=/; SameSite=Lax; Secure");
    expect(consentCookie("essential", false)).toBe("tl_consent=essential; Max-Age=31536000; Path=/; SameSite=Lax");
  });

  test("a visitor keeps the number for a year and a session for half an hour", () => {
    expect(idCookies({ visitor: V, session: S }, true)).toEqual([
      `tl_vid=${V}; Max-Age=31536000; Path=/; SameSite=Lax; Secure`,
      `tl_sid=${S}; Max-Age=1800; Path=/; SameSite=Lax; Secure`,
    ]);
  });

  test("numbers that are there are used, and made where they are missing or broken", () => {
    const make = () => S;
    expect(idsFrom(`tl_vid=${V}; tl_sid=${S}`, make)).toEqual({ visitor: V, session: S, fresh: false });
    expect(idsFrom(`tl_vid=${V}`, make)).toEqual({ visitor: V, session: S, fresh: true });
    expect(idsFrom("tl_vid=<script>; tl_sid=1", make)).toEqual({ visitor: S, session: S, fresh: true });
  });

  test("a cookie is found by its whole name", () => expect(readCookie("xtl_vid=1; tl_vid=2", "tl_vid")).toBe("2"));
});

test.each([
  [CHROME, "Chrome 143", "Windows"],
  [`${CHROME} Edg/142.0`, "Edge 142", "Windows"],
  ["Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox 140", "Linux"],
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", "Safari 18", "iOS"],
  ["Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36", "Chrome 143", "Android"],
  ["", "other ", "other"],
])("%s", (agent, browser, system) => {
  const { name, version } = browserOf(agent);
  expect([`${name} ${version}`, systemOf(agent)]).toEqual([browser, system]);
});
