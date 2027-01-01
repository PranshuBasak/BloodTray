// Makes the files that both programs are timed on, in out/bench-data. All of it comes from the site's
// free demo files, from ffmpeg and from a fixed random number, so it is the same on every PC.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const data = join(root, "out", "bench-data");
const demo = (name) => join(root, "site", "scripts", "demo", name);
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });

let seed = 20270101;
const random = (below) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 4294967296) * below);
};

export function makeData() {
  const done = join(data, "done");
  if (existsSync(done)) return;
  mkdirSync(join(data, "twins"), { recursive: true });
  // A photo of 12 megapixels with grain, as a camera gives it.
  const photo = ["-i", demo("milkyway.jpg"), "-vf", "scale=4000:3000:flags=lanczos,noise=alls=7:allf=u:all_seed=1", "-frames:v", "1"];
  ffmpeg(...photo, "-q:v", "2", join(data, "photo.jpg"));
  ffmpeg(...photo, "-pix_fmt", "rgb24", join(data, "photo.png"));
  // Ten seconds of 1080p with stereo sound, and a minute of sound.
  ffmpeg("-stream_loop", "1", "-i", demo("coast.mp4"), "-f", "lavfi", "-i", "aevalsrc='0.3*sin(2*PI*220*t)*(1+sin(2*PI*0.5*t))/2|0.3*sin(2*PI*330*t)':s=48000", "-t", "10", "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", join(data, "clip.mp4"));
  ffmpeg("-stream_loop", "20", "-i", demo("interview.mp3"), "-t", "60", "-ac", "2", "-ar", "48000", join(data, "speech.wav"));

  const words = "the quick brown fox jumps over a lazy dog while small tools wait beside the clock and Příliš žluťoučký kůň úpěl ďábelské ódy in every tray".split(" ");
  const line = () => Array.from({ length: 6 + random(10) }, () => words[random(words.length)]).join(" ");
  const lines = Array.from({ length: 60000 }, line);
  writeFileSync(join(data, "text.txt"), lines.join("\n"));
  const rows = Array.from({ length: 30000 }, (_, id) => ({ id, name: line(), score: random(100000) / 100, on: random(2) === 1, tags: [words[random(words.length)], words[random(words.length)]] }));
  writeFileSync(join(data, "rows.json"), JSON.stringify(rows));
  // 1,500 files, a third of them with a copy, from 1 KB to 2 MB.
  for (let i = 0; i < 1500; i++) {
    const big = i % 30 === 0;
    const bytes = Buffer.alloc(big ? 2_000_000 : 1000 + random(60000));
    for (let at = 0; at + 4 <= bytes.length; at += big ? 64 : 4) bytes.writeUInt32LE(random(4294967295), at);
    const folder = join(data, "twins", String(i % 25));
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `${i}.bin`), bytes);
    if (i % 3 === 0) writeFileSync(join(folder, `${i} copy.bin`), bytes);
  }
  writeFileSync(done, "");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) makeData();
