import { effect, frame, sampler, surface } from "vgpu";
import { pageGpu, pictureTexture } from "@/lib/gpu";
import { loop, type Show } from "@/lib/stage";
import shader from "@/shaders/halftone.wgsl";

/** A picture in dots `cell` pixels apart, which lean away from the pointer. Those behind `words` are dim. */
export async function halftoneShow(canvas: HTMLCanvasElement, room: HTMLElement, src: string, cell: number, words: Element): Promise<Show> {
  const gpu = await pageGpu();
  const output = surface(gpu, canvas, { dpr: [1, 2] });
  const picture = await pictureTexture(gpu, src);
  const [width, height] = picture.size as readonly [number, number];
  const pointer = { x: -1e4, y: -1e4, push: 0, wanted: 0 };
  let time = 0;

  const layout = () => {
    const box = canvas.getBoundingClientRect();
    const text = words.getBoundingClientRect();
    const scale = output.size[0] / Math.max(1, box.width);
    const over = text.top < box.bottom;
    return {
      scale,
      size: output.size,
      cell: cell * scale,
      reach: 130 * scale,
      calm: over
        ? [text.left - box.left, text.top - box.top, text.right - box.left, text.bottom - box.top].map((v) => v * scale)
        : [-1e4, -1e4, -9e3, -9e3],
    };
  };
  let place = layout();
  const field = () => ({
    size: place.size,
    cell: place.cell,
    time,
    aspect: width / height,
    push: pointer.push,
    reach: place.reach,
    pointer: [pointer.x * place.scale, pointer.y * place.scale],
    calm: place.calm,
  });
  const pass = effect(gpu, shader, {
    set: { field: field(), picture, smooth_sampler: sampler(gpu, { magFilter: "linear", minFilter: "linear" }) },
  });
  await pass.compile({ colors: [output.format] });
  output.onResize(() => {
    place = layout();
  });

  const target = { x: 0, y: 0 };
  const move = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    target.x = event.clientX - box.left;
    target.y = event.clientY - box.top;
    // It comes in where it is, not from where it last was.
    if (pointer.push < 0.02) Object.assign(pointer, target);
    pointer.wanted = 1;
  };
  const away = () => {
    pointer.wanted = 0;
  };
  room.addEventListener("pointermove", move, { passive: true });
  room.addEventListener("pointerleave", away, { passive: true });

  const run = loop((elapsed) => {
    time += elapsed;
    const near = 1 - Math.exp(-elapsed * 9);
    pointer.x += (target.x - pointer.x) * near;
    pointer.y += (target.y - pointer.y) * near;
    pointer.push += (pointer.wanted - pointer.push) * (1 - Math.exp(-elapsed * 5));
    pass.set({ field: field() });
    frame(gpu, (current) => current.pass(output, pass));
  });
  return {
    ...run,
    lost: gpu.lost,
    dispose() {
      run.pause();
      output.dispose();
      room.removeEventListener("pointermove", move);
      room.removeEventListener("pointerleave", away);
      picture.destroy();
    },
  };
}
