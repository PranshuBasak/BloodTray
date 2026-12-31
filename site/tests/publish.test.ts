import { describe, expect, test } from "vitest";
import { feedOf, releaseOf, releaseSql, storagePath } from "../scripts/publish.mjs";

const offer = { version: "0.2.0-preview", name: "BloodTray-0.2.0-preview-x64.zip", url: "https://a.supabase.co/x.zip", bytes: 12, sha256: "a".repeat(64), notes: "It's new" };

describe("publishing a version", () => {
  test("each version has a folder of its own", () => expect(storagePath(offer)).toBe("releases/v0.2.0-preview/BloodTray-0.2.0-preview-x64.zip"));

  test("the row becomes the only latest, and text cannot break out of it", () => {
    const sql = releaseSql(offer);
    expect(sql).toContain("update public.releases set is_latest = false where is_latest;");
    expect(sql).toContain("'It''s new'");
    expect(sql).toMatch(/^begin;[\s\S]*on conflict \(version\) do update[\s\S]*commit;$/);
  });

  test("a version, checksum or address that is none is refused", () => {
    for (const wrong of [{ version: "1.0'; drop table x; --" }, { sha256: "abc" }, { url: "http://a/x.zip" }, { name: "a b.zip" }]) {
      expect(() => releaseSql({ ...offer, ...wrong })).toThrow();
    }
  });

  test("the feed says what is newest", () => {
    expect(feedOf(offer, "2026-12-26T00:00:00.000Z")).toEqual({ version: offer.version, notes: offer.notes, pub_date: "2026-12-26T00:00:00.000Z", url: offer.url, size: 12, sha256: offer.sha256 });
  });

  test("the website gets the setup first and the zip beside it", () => {
    const setup = { ...offer, name: "BloodTray-0.2.0-preview-setup.exe", url: "https://a.supabase.co/s.exe", sha256: "b".repeat(64) };
    expect(releaseOf(setup, offer)).toEqual({
      version: "0.2.0-preview", url: setup.url, bytes: 12, sha256: setup.sha256,
      zip: { url: offer.url, bytes: 12, sha256: offer.sha256 },
      page: "https://github.com/PranshuBasak/BloodTray/releases/tag/v0.2.0-preview",
    });
  });
});
