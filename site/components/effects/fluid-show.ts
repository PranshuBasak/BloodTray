import { surface } from "vgpu";
import { pageGpu } from "@/lib/gpu";
import { loop, type Show } from "@/lib/stage";
import { watchStir } from "@/lib/stir";
import { createFluid, destroyFluid, type Layout, prepareFluid, renderFluid, resizeFluid, stepFluid } from "@/shaders/fluid/simulation";

const STEP = 1 / 60;

/** Light that rises from `light` as if it were smoke, dim behind `words`. */
export async function fluidShow(canvas: HTMLCanvasElement, room: HTMLElement, light: Element, words: Element): Promise<Show> {
  const gpu = await pageGpu();
  const output = surface(gpu, canvas, { dpr: [1, 2] });
  const fluid = createFluid(gpu);
  const stir = watchStir(room);

  const layout = (): Layout => {
    const box = canvas.getBoundingClientRect();
    const lamp = light.getBoundingClientRect();
    const text = words.getBoundingClientRect();
    const scale = output.size[0] / Math.max(1, box.width);
    const at = (x: number, y: number) => [(x - box.left) * scale, (y - box.top) * scale] as const;
    return {
      // The taskbar covers the light itself: the light comes over its edge.
      light: [(lamp.left + lamp.width / 2 - box.left) / Math.max(1, box.width), 0],
      calm: [...at(text.left, text.top), ...at(text.right, text.bottom)],
      reach: 260 * scale,
    };
  };
  await prepareFluid(fluid, output, layout());
  output.onResize(() => resizeFluid(fluid, output, layout()));

  // A phone has less power to spare: there the light goes at half the pace, which only makes it calmer.
  const pace = matchMedia("(pointer: coarse)").matches ? 0.5 : 1;
  let owed = 0;
  const run = loop((elapsed) => {
    // A slow computer gets slower light, not a longer wait.
    owed = Math.min(owed + elapsed * pace, 2 * STEP);
    if (owed < STEP) return;
    for (; owed >= STEP; owed -= STEP) stepFluid(fluid, stir);
    renderFluid(fluid, output);
  });
  return {
    ...run,
    lost: gpu.lost,
    dispose() {
      run.pause();
      output.dispose();
      stir.dispose();
      destroyFluid(fluid);
    },
  };
}
