import sharp, { type Sharp } from "sharp";
import { expect, test } from "vitest";
import { MARK_ARROW, MARK_ROUNDING, MARK_TURNS } from "@/lib/mark";

test("the drawn mark covers the app's own", async () => {
  const arrows = MARK_TURNS.map(
    (turn) =>
      `<path d="${MARK_ARROW}" transform="rotate(${turn} 50 50)" fill="#fff" stroke="#fff" stroke-width="${MARK_ROUNDING}" stroke-linejoin="round"/>`,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">${arrows.join("")}</svg>`;
  const alpha = (image: Sharp) => image.ensureAlpha().extractChannel(3).raw().toBuffer();
  const drawn = await alpha(sharp(Buffer.from(svg)));
  const app = await alpha(sharp("../assets/mark.png").resize(512));
  let both = 0;
  let either = 0;
  for (let i = 0; i < drawn.length; i++) {
    const a = drawn[i] > 127;
    const b = app[i] > 127;
    if (a && b) both++;
    if (a || b) either++;
  }
  expect(both / either).toBeGreaterThan(0.97);
});
