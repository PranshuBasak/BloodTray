// Publishes a zip of the app in Supabase: the file, its row in public.releases, latest.json, and
// content/release.json, which is what the website offers.
// Run: npm run publish:app -- ../out/release/Traylit-0.1.0-preview-x64.zip 0.1.0-preview "What is new"
// Needs `npx supabase login` and `npx supabase link` once. No key is kept on this computer for it.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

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

/** @param {string[]} args */
function supabase(...args) {
  const cli = new URL("../node_modules/supabase/dist/supabase.js", import.meta.url);
  return execFileSync(process.execPath, [cli.pathname.replace(/^\/(\w:)/, "$1"), ...args, "--remote", "--experimental", "--yes"], { stdio: "inherit", cwd: new URL("..", import.meta.url) });
}

async function main() {
  const [file, version, ...words] = process.argv.slice(2);
  if (!file || !version) throw new Error("Give the zip, its version and what is new.");
  const path = resolve(file);
  const content = readFileSync(path);
  if (content.length > LIMIT) throw new Error("The zip is over 50 MB, which is the most that Supabase takes.");
  const name = basename(path);
  if (!name.includes(version)) throw new Error(`${name} is not version ${version}.`);
  const sha256 = createHash("sha256").update(content).digest("hex");
  const at = storagePath({ version, name });
  const offer = { version, name, url: `${PROJECT}/storage/v1/object/public/${at}`, bytes: content.length, sha256, notes: words.join(" ") };
  const sql = releaseSql(offer);

  const temp = mkdtempSync(join(tmpdir(), "traylit-publish-"));
  try {
    supabase("storage", "cp", path, `ss:///${at}`, "--content-type", "application/zip", "--cache-control", forever);
    // Nobody is sent to the file before it is known to be whole.
    const there = Buffer.from(await (await fetch(offer.url)).arrayBuffer());
    if (createHash("sha256").update(there).digest("hex") !== sha256) throw new Error("What arrived is not what was sent. Nothing points at it yet.");
    writeFileSync(join(temp, "release.sql"), sql);
    supabase("db", "query", "--file", join(temp, "release.sql"));
    writeFileSync(join(temp, "latest.json"), JSON.stringify(feedOf(offer, new Date().toISOString()), null, 2));
    supabase("storage", "cp", join(temp, "latest.json"), "ss:///releases/latest.json", "--content-type", "application/json", "--cache-control", aMinute);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  const mirror = `https://github.com/PranshuBasak/Traylit/releases/download/v${version}/${name}`;
  writeFileSync(new URL("../content/release.json", import.meta.url), `${JSON.stringify({ version, url: offer.url, mirror, bytes: offer.bytes, sha256 }, null, 2)}\n`);
  console.log(`\nVersion ${version} is at ${offer.url}\ncontent/release.json points at it: commit and push it for the website to offer it.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
