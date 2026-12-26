type Point = { x: number; y: number };
type Size = { width: number; height: number };

/** Pixels between the pointer and the picture beside it. */
const GAP = 32;
const EDGE = 12;

/** The top left of a picture beside the pointer, right of it if there is room, inside the window always. */
export function previewPlace(pointer: Point, size: Size, view: Size): Point {
  const right = pointer.x + GAP;
  const x = right + size.width + EDGE <= view.width ? right : pointer.x - GAP - size.width;
  const within = (at: number, least: number, room: number) => Math.min(Math.max(at, Math.min(least, room)), Math.max(0, room - least));
  return {
    x: within(x, EDGE, view.width - size.width),
    y: within(pointer.y - size.height / 2, EDGE, view.height - size.height),
  };
}
