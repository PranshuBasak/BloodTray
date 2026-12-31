import Image from "next/image";
import { MaskReveal } from "@/components/effects/mask-reveal";
import { ImageCompare } from "@/components/ui/image-compare";
import { facts } from "@/lib/facts";

const kb = (bytes: number) => `${Math.round(bytes / 1000)}\u00a0KB`;

export function Cutout() {
  const { before, after, quality } = facts.jpeg;
  const half = { width: 1360, height: 850, sizes: "(min-width: 1024px) 60vw, 92vw", className: "w-full", draggable: false };
  return (
    <section id="cutout" className="pb-24 md:pb-36">
      <MaskReveal photo="/photos/kingfisher.webp" cutout="/photos/kingfisher-cut.webp" alt="A kingfisher on a branch, cut out of its photo.">
        <h2>Take the background away.</h2>
        <p className="lead mt-6">
          Drop a photo, get the subject alone on a transparent PNG. BloodTray made this one, without going online.
        </p>
      </MaskReveal>
      <div className="wide mt-24 grid items-center gap-10 md:mt-36 lg:grid-cols-[1.7fr_1fr]">
        <ImageCompare
          label={`The photo before and after JPEG compression`}
          tags={[kb(before), kb(after)]}
          className="rounded-xl"
          before={<Image src="/photos/marina-before.webp" alt="" {...half} />}
          after={<Image src="/photos/marina-after.webp" alt="A lighthouse on a cliff, after compression." {...half} />}
        />
        <div>
          <h3>Half the size. Find the difference.</h3>
          <p className="lead mt-4">
            JPEG compression took this photo from {kb(before)} to {kb(after)}, at quality {quality}. The
            original stays as it was.
          </p>
        </div>
      </div>
    </section>
  );
}
