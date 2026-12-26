/** The pointer as something that stirs: where it was, where it is and how fast it goes. Places are
 * from 0 to 1 within the watched element, upwards. */
export type Stir = {
  readonly active: boolean;
  readonly from: [number, number];
  readonly to: [number, number];
  readonly velocity: [number, number];
  /** Takes what has come as seen. */
  settle(): void;
  dispose(): void;
};

const FASTEST = 2.5;
const within = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

/** Watches the pointer over `element`. It only listens, so the page scrolls and clicks as ever. */
export function watchStir(element: HTMLElement): Stir {
  let from: [number, number] = [0.5, 0.5];
  let to: [number, number] = [0.5, 0.5];
  let velocity: [number, number] = [0, 0];
  let last = 0;
  let left = 0;

  const move = (event: PointerEvent) => {
    if (!event.isPrimary) return;
    const box = element.getBoundingClientRect();
    const next: [number, number] = [
      (event.clientX - box.left) / Math.max(1, box.width),
      1 - (event.clientY - box.top) / Math.max(1, box.height),
    ];
    // The first sight of the pointer is no movement.
    const elapsed = (event.timeStamp - last) / 1000;
    if (last === 0 || elapsed > 0.25) {
      from = to = next;
      velocity = [0, 0];
    } else {
      const seconds = Math.max(0.004, elapsed);
      from = to;
      to = next;
      velocity = [within((to[0] - from[0]) / seconds, FASTEST), within((to[1] - from[1]) / seconds, FASTEST)];
      left = 2;
    }
    last = event.timeStamp;
  };
  const away = () => {
    last = 0;
    left = 0;
  };
  element.addEventListener("pointermove", move, { passive: true });
  element.addEventListener("pointerleave", away, { passive: true });

  return {
    get active() {
      return left > 0;
    },
    get from() {
      return from;
    },
    get to() {
      return to;
    },
    get velocity() {
      return velocity;
    },
    settle() {
      from = to;
      if (left > 0) {
        velocity = [velocity[0] * 0.45, velocity[1] * 0.45];
        left--;
      }
    },
    dispose() {
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerleave", away);
    },
  };
}
