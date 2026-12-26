import type { Gpu } from "vgpu";

let shared: Promise<Gpu> | undefined;

/** The one graphics device of the page, made for the first effect that needs it. */
export function pageGpu(): Promise<Gpu> {
  shared ??= import("vgpu").then(({ init }) => init());
  return shared;
}
