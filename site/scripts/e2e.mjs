// Builds the site with a counter on this computer, which tests/e2e/visits.spec.ts plays, so that
// nothing leaves it. Then runs the tests: npm run e2e -- <name>
import { spawnSync } from "node:child_process";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:3109";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-key";
for (const [file, ...rest] of [["node_modules/next/dist/bin/next", "build"], ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)]]) {
  const { status } = spawnSync(process.execPath, [file, ...rest], { stdio: "inherit" });
  if (status !== 0) process.exit(status ?? 1);
}
