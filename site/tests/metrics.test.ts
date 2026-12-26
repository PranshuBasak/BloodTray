import { describe, expect, test } from "vitest";
import { browserOf, type Glance, leaveHit, MAY_COUNT, systemOf, viewHit } from "@/lib/metrics";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const glance: Glance = {
  url: "https://traylit.pranshubasak.site/about?utm_source=reddit&token=secret#why",
  referrer: "https://www.reddit.com/r/windows/comments/abc?user=me",
  agent: CHROME,
  language: "en-IN",
  timeZone: "Asia/Kolkata",
  width: 1536,
  touch: false,
};

describe("what is counted", () => {
  test("a page view holds nothing that names a person or repeats an address", () => {
    expect(viewHit(glance)).toEqual({
      name: "view",
      path: "/about",
      entry: true,
      referrer: "www.reddit.com",
      source: "reddit",
      browser: "Chrome",
      system: "Windows",
      device: "computer",
      language: "en",
      zone: "Asia/Kolkata",
      width: 1500,
    });
    expect(JSON.stringify(viewHit(glance))).not.toMatch(/secret|user=me|abc|143/);
  });

  test("a view that comes from the site itself is no new visit", () => {
    const hit = viewHit({ ...glance, referrer: "https://traylit.pranshubasak.site/" });
    expect(hit.entry).toBe(false);
    expect(hit).not.toHaveProperty("referrer");
  });

  test("a visit without a referrer counts as direct", () => {
    const hit = viewHit({ ...glance, url: "https://traylit.pranshubasak.site/", referrer: "" });
    expect(hit).toMatchObject({ entry: true, path: "/" });
    expect(hit).not.toHaveProperty("referrer");
    expect(hit).not.toHaveProperty("source");
  });

  test("the end of a view: how long, how far, and to which section", () => {
    expect(leaveHit("/", 83.4, 0.618, "tools")).toEqual({ name: "leave", path: "/", seconds: 83, scroll: 60, section: "tools" });
    expect(leaveHit("/", 999_999, 3, null)).toEqual({ name: "leave", path: "/", seconds: 3600, scroll: 100 });
  });
});

test.each([
  [CHROME, "Chrome", "Windows"],
  [`${CHROME} Edg/143.0`, "Edge", "Windows"],
  ["Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox", "Linux"],
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", "Safari", "iOS"],
  ["Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36", "Chrome", "Android"],
  ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", "Safari", "macOS"],
  ["", "other", "other"],
])("%s", (agent, browser, system) => {
  expect([browserOf(agent), systemOf(agent)]).toEqual([browser, system]);
});

describe("who is not counted", () => {
  const usual = { doNotTrack: null, globalPrivacyControl: undefined, webdriver: false, optedOut: false };
  test("a usual visitor is", () => expect(MAY_COUNT(usual)).toBe(true));
  test.each([{ doNotTrack: "1" }, { globalPrivacyControl: true }, { webdriver: true }, { optedOut: true }])("%o", (sign) => {
    expect(MAY_COUNT({ ...usual, ...sign })).toBe(false);
  });
});
