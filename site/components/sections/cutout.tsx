import Image from "next/image";
import { facts } from "@/lib/facts";

const kb = (bytes: number) => `${Math.round(bytes / 1000)} KB`;

export function Cutout() {
  const { before, after, quality } = facts.jpeg;
  return (
    <section id="cutout" className="py-24 md:py-36">
      <div className="relative">
        <Image
          src="/photos/kingfisher-cut.webp"
          alt="A kingfisher on a branch, cut out of its photo."
          width={1600}
          height={1060}
          sizes="100vw"
          className="w-full"
        />
        <div className="wide md:absolute md:top-[16%] md:right-0 md:w-[46%]">
          <h2>Take the background away.</h2>
          <p className="lead mt-6">
            Drop a photo, get the subject alone on a transparent PNG. Traylit made this one, without going
            online.
          </p>
        </div>
      </div>
      <div className="wide mt-24 grid items-center gap-10 lg:grid-cols-[1.7fr_1fr]">
        <Image
          src="/photos/marina-after.webp"
          alt="A lighthouse on a cliff, after compression."
          width={1360}
          height={850}
          sizes="(min-width: 1024px) 60vw, 92vw"
          className="rounded-xl"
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
