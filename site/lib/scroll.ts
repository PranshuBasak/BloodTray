import { SCRUB } from "@/lib/motion";

/** Tells `follow` how much of `scene` has been scrolled past the window, from 0 to 1, with a slight
 * lag. Returns how to stop. */
export async function followScroll(scene: Element, follow: (part: number) => void): Promise<() => void> {
  const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
  gsap.registerPlugin(ScrollTrigger);
  const scroll = { part: 0 };
  const tween = gsap.to(scroll, {
    part: 1,
    ease: "none",
    onUpdate: () => follow(scroll.part),
    scrollTrigger: { trigger: scene, start: "top top", end: "bottom bottom", scrub: SCRUB },
  });
  follow(scroll.part);
  return () => {
    tween.scrollTrigger?.kill();
    tween.kill();
  };
}
