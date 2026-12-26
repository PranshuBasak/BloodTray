import { KindCovers } from "@/components/kind-covers";
import { byGroup, GROUP_NAMES, GROUPS, type Group, working } from "@/lib/tools";

const WORDS: Record<Group, string> = {
  photo: "Crop, resize, cut out, find colours.",
  video: "Shrink, crop, slow down, make a GIF.",
  audio: "Level, clean, split voice from music.",
  utils: "Passwords, QR codes, symbols, PDFs.",
  text: "Count, tidy, format, encode.",
  time: "Stopwatch, countdown, random pick.",
};

export function Kinds() {
  const groups = byGroup(working);
  return (
    <section id="kinds" className="overflow-hidden py-24 md:py-36">
      <div className="wide mb-10 md:mb-14">
        <h2>Six kinds of work.</h2>
      </div>
      <KindCovers
        kinds={GROUPS.map((group) => ({
          group,
          name: GROUP_NAMES[group],
          count: groups[group].length,
          words: WORDS[group],
        }))}
      />
    </section>
  );
}
