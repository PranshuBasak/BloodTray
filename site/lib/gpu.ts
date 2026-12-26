import type { Gpu } from "vgpu";

let shared: Promise<Gpu> | undefined;

/** The one graphics device of the page, made for the first effect that needs it. */
export function pageGpu(): Promise<Gpu> {
  shared ??= import("vgpu").then(async ({ init }) => {
    const gpu = await init();
    // An effect further down can still have a new one.
    void gpu.lost.then(() => {
      shared = undefined;
    });
    return gpu;
  });
  return shared;
}

/** A picture as something shaders can read. */
export async function pictureTexture(gpu: Gpu, src: string) {
  const { texture } = await import("vgpu");
  const picture = new Image();
  picture.src = src;
  await picture.decode();
  const bitmap = await createImageBitmap(picture);
  const size = [bitmap.width, bitmap.height] as const;
  const made = texture(gpu, {
    kind: "2d",
    size,
    format: "rgba8unorm",
    usage: ["texture_binding", "copy_dst", "render_attachment"],
  });
  gpu.gpu.queue.copyExternalImageToTexture({ source: bitmap }, { texture: made.gpu }, [...size]);
  bitmap.close();
  return made;
}
