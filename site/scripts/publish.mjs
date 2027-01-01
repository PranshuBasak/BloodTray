// Publishes a version of the app in Supabase: its setup and its zip from out/release, the row in
// public.releases, latest.json, and content/release.json, which is what the website offers.
// Run: npm run publish:app -- 0.1.0-preview "What is new"
// Needs `npx supabase login` and `npx supabase link` once. No key is kept on this computer for it.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** @typedef {{ version: string, name: string, url: string, bytes: number, sha256: string, notes: string }} Offer */

const PROJECT = "https://zbxkfdcxkpnbdcgstdtp.supabase.co";
const LIMIT = 50 * 1024 * 1024; // a file, on the free plan
const forever = "max-age=31536000";
const aMinute = "max-age=60";

/** @param {Pick<Offer, "version" | "name">} offer */
export const storagePath = ({ version, name }) => `releases/v${version}/${name}`;

/** @param {Offer} offer @returns {string} */
export function releaseSql({ version, name, url, bytes, sha256, notes }) {
  if (!/^\d+\.\d+\.\d+(-[a-z0-9.]+)?$/.test(version)) throw new Error(`${version} is no version`);
  if (!/^[\w.-]+$/.test(name)) throw new Error(`${name} is no file name for the web`);
  if (!/^https:\/\/[\w./-]+$/.test(url)) throw new Error(`${url} is no address`);
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error("the checksum is no SHA-256");
  if (!Number.isSafeInteger(bytes) || bytes <= 0) throw new Error("the size is no size");
  return `begin;
update public.releases set is_latest = false where is_latest;
insert into public.releases (version, file_name, url, size_bytes, sha256, notes, is_latest)
values ('${version}', '${name}', '${url}', ${bytes}, '${sha256}', '${notes.replaceAll("'", "''")}', true)
on conflict (version) do update set file_name = excluded.file_name, url = excluded.url, size_bytes = excluded.size_bytes,
  sha256 = excluded.sha256, notes = excluded.notes, published_at = now(), is_latest = true;
commit;`;
}

/** @param {Offer} offer @param {string} now */
export const feedOf = ({ version, notes, url, bytes, sha256 }, now) => ({ version, notes, pub_date: now, url, size: bytes, sha256 });

/** What the website offers: the setup, and the zip beside it. @param {Offer} setup @param {Offer} zip */
export const releaseOf = (setup, zip) => {
  /** @param {Offer} offer */
  const file = ({ url, bytes, sha256 }) => ({ url, bytes, sha256 });
  return { version: setup.version, ...file(setup), zip: file(zip), page: `https://github.com/PranshuBasak/BloodTray/releases/tag/v${setup.version}` };
};

const site = fileURLToPath(new URL("..", import.meta.url));

/** For the command line of Supabase, which takes the `C:` of a whole path for a protocol. @param {string} path */
const local = (path) => relative(site, path).replaceAll("\\", "/");

/** @param {string[]} args */
function supabase(...args) {
  const cli = new URL("../node_modules/supabase/dist/supabase.js", import.meta.url);
  return execFileSync(process.execPath, [cli.pathname.replace(/^\/(\w:)/, "$1"), ...args, "--remote", "--experimental", "--yes"], { stdio: "inherit", cwd: site });
}

/** @param {string} path @param {string} version @param {string} notes @returns {{ offer: Offer, path: string, at: string }} */
function describe(path, version, notes) {
  const content = readFileSync(path);
  if (content.length > LIMIT) throw new Error(`${path} is over 50 MB, which is the most that Supabase takes.`);
  const name = basename(path);
  const at = storagePath({ version, name });
  return { path, at, offer: { version, name, url: `${PROJECT}/storage/v1/object/public/${at}`, bytes: content.length, sha256: createHash("sha256").update(content).digest("hex"), notes } };
}

/** The SHA-256 of what is at an address, or "" if there is nothing. @param {string} url */
async function sumOf(url) {
  const answer = await fetch(url);
  return answer.ok ? createHash("sha256").update(Buffer.from(await answer.arrayBuffer())).digest("hex") : "";
}

async function main() {
  const [version, ...words] = process.argv.slice(2);
  if (!version) throw new Error("Give the version and what is new.");
  const folder = new URL("../../out/release/", import.meta.url);
  const here = (/** @type {string} */ name) => describe(fileURLToPath(new URL(name, folder)), version, words.join(" "));
  const setup = here(`BloodTray-${version}-setup.exe`);
  const zip = here(`BloodTray-${version}-x64.zip`);
  const sql = releaseSql(setup.offer);

  const temp = mkdtempSync(join(tmpdir(), "bloodtray-publish-"));
  try {
    for (const { offer, path, at } of [setup, zip]) {
      // A second run goes on where the first one stopped.
      if ((await sumOf(offer.url)) === offer.sha256) continue;
      supabase("storage", "cp", local(path), `ss:///${at}`, "--content-type", at.endsWith(".zip") ? "application/zip" : "application/octet-stream", "--cache-control", forever);
      // Nobody is sent to the file before it is known to be whole.
      if ((await sumOf(offer.url)) !== offer.sha256) throw new Error(`${offer.name} did not arrive as it was sent. Nothing points at it yet.`);
    }
    writeFileSync(join(temp, "release.sql"), sql);
    supabase("db", "query", "--file", join(temp, "release.sql"));
    writeFileSync(join(temp, "latest.json"), JSON.stringify(feedOf(setup.offer, new Date().toISOString()), null, 2));
    // Supabase doesn't write over a file.
    if (await sumOf(`${PROJECT}/storage/v1/object/public/releases/latest.json`)) supabase("storage", "rm", "ss:///releases/latest.json");
    supabase("storage", "cp", local(join(temp, "latest.json")), "ss:///releases/latest.json", "--content-type", "application/json", "--cache-control", aMinute);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  writeFileSync(new URL("../content/release.json", import.meta.url), `${JSON.stringify(releaseOf(setup.offer, zip.offer), null, 2)}\n`);
  console.log(`\nVersion ${version} is in Supabase. content/release.json points at it: commit and push it for the website to offer it.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
