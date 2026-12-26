import { describe, expect, test } from "vitest";
import { downloadState, megabytes, type Release } from "@/lib/release";

const release: Release = { version: "0.1.0-preview", url: "https://example.test/a.zip", bytes: 8_512_345, sha256: "ab".repeat(32) };
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36";
const OTHERS = {
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15",
  iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36",
  linux: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
};

describe("what the download button does", () => {
  test("a Windows PC gets the zip", () => expect(downloadState(release, WINDOWS)).toBe("ready"));

  test.each(Object.entries(OTHERS))("%s is told that it is for Windows", (_, agent) => {
    expect(downloadState(release, agent)).toBe("not-windows");
  });

  test("a browser that does not say gets the zip", () => expect(downloadState(release, "")).toBe("ready"));

  test("without a release there is nothing to get, on any computer", () => {
    expect(downloadState(null, WINDOWS)).toBe("soon");
    expect(downloadState(null, OTHERS.mac)).toBe("soon");
  });
});

test("the size is told as Windows does not, but as people do", () => {
  expect(megabytes(8_512_345)).toBe("8.5\u00a0MB");
});
