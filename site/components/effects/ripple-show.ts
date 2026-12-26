import { effect, frame, sampler, surface } from "vgpu";
import { pageGpu, pictureTexture } from "@/lib/gpu";
import { addRipple, alive, RIPPLES, type Ripple } from "@/lib/ripple";
import { loop, type Show } from "@/lib/stage";
import shader from "@/shaders/ripple.wgsl";

/** A picture under water. `drop` starts a wave at a place from 0 to 1, downwards. */
export async function rippleShow(canvas: HTMLCanvasElement, src: string): Promise<Show & { drop(x: number, y: number): void }> {
  const gpu = await pageGpu();
  const output = surface(gpu, canvas, { dpr: [1, 2] });
  const picture = await pictureTexture(gpu, src);
  let ripples: Ripple[] = [];
  let now = 0;
  let calm = false;

  const water = () => ({
    aspect: output.size[0] / output.size[1],
    waves: Array.from({ length: RIPPLES }, (_, i) => {
      const r = ripples[i];
      return r ? [r.x, r.y, now - r.start, 0] : [0, 0, -1, 0];
    }),
  });
  const pass = effect(gpu, shader, {
    set: {
      water: water(),
      picture,
      smooth_sampler: sampler(gpu, { magFilter: "linear", minFilter: "linear" }),
    },
  });
  await pass.compile({ colors: [output.format] });
  output.onResize(() => {
    calm = false;
  });

  const run = loop((elapsed) => {
    now += elapsed;
    if (calm) return;
    // The last picture is the one without a wave.
    calm = !alive(ripples, now);
    if (calm) ripples = [];
    pass.set({ water: water() });
    frame(gpu, (current) => current.pass(output, pass));
  });
  return {
    ...run,
    lost: gpu.lost,
    drop(x, y) {
      ripples = addRipple(ripples, { x, y, start: now });
      calm = false;
    },
    dispose() {
      run.pause();
      output.dispose();
      picture.destroy();
    },
  };
}
