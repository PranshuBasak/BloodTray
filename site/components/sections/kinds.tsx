import Image from "next/image";
import { byGroup, GROUP_NAMES, GROUPS, type Group, working } from "@/lib/tools";

/** The tool whose page stands for its group. */
const COVERS: Record<Group, string> = {
  video: "vcrop",
  photo: "effects",
  audio: "normalize",
  utils: "color",
  text: "json",
  time: "watch",
};

export function Kinds() {
  const groups = byGroup(working);
  return (
    <section id="kinds" className="py-24 md:py-36">
      <div className="wide">
        <h2>Six kinds of work.</h2>
        <ul className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {GROUPS.map((group) => (
            <li key={group}>
              <Image
                src={`/shots/${COVERS[group]}.webp`}
                alt=""
                width={1000}
                height={672}
                sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 92vw"
                className="rounded-xl border"
              />
              <p className="mt-3 flex justify-between">
                {GROUP_NAMES[group]} <span className="text-muted-foreground">{groups[group].length} tools</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
