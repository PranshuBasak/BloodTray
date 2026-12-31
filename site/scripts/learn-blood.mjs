// Runs every Blood example of the course that is marked "checked" through the real compiler: each becomes a
// file of a package of its own, and all of them are tested. Needs Blood. Run: npm run learn-blood
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const course = fileURLToPath(new URL("../content/learn", import.meta.url));
const repo = fileURLToPath(new URL("../..", import.meta.url));
const folder = mkdtempSync(join(tmpdir(), "bloodtray-learn-"));
let count = 0;
const members = [];
for (const file of readdirSync(course).filter((f) => f.endsWith(".mdx"))) {
  for (const [, code] of readFileSync(join(course, file), "utf8").matchAll(/```blood checked\r?\n([\s\S]*?)```/g)) {
    const name = code.match(/^namespace (\w+)/m)?.[1];
    if (!name) throw new Error(`${file}: a checked example without a namespace`);
    if (members.includes(name)) throw new Error(`${file}: the namespace ${name} comes twice`);
    members.push(name);
    mkdirSync(join(folder, name));
    writeFileSync(join(folder, name, "package.blood"), `Package {\n    name: "${name}"\n}\n`);
    writeFileSync(join(folder, name, `${name}.blood`), code);
    count++;
  }
}
writeFileSync(join(folder, "workspace.blood"), `Workspace { members: [${members.map((m) => `"${m}"`).join(", ")}], toolchain: "0.0.28" }\n`);
try {
  const said = execFileSync("cmd", ["/c", join(repo, "tools", "b.cmd"), "blood", "check", "--all-errors"], { cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  console.log(said.trim().split("\n").at(-1));
  const tested = execFileSync("cmd", ["/c", join(repo, "tools", "b.cmd"), "blood", "test", "--all-reaching"], { cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  console.log(tested.trim().split("\n").at(-1));
  console.log(`${count} examples of the course compile, and their tests pass`);
} catch (error) {
  console.error(`${error.stdout ?? ""}\n${error.stderr ?? ""}`.trim());
  process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
