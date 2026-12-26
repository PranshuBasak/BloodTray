import { ConvertDemo } from "@/components/convert-demo";
import { facts } from "@/lib/facts";

export function Convert() {
  return (
    <section id="convert" className="py-24 md:py-36">
      <div className="wide">
        <div className="grid items-end gap-6 md:grid-cols-[1.4fr_1fr]">
          <h2>Drop one format, get another.</h2>
          <p className="lead">
            The Mega Converter writes {facts.formats} formats of pictures, video, sound and subtitles, one file
            or a whole batch at a time.
          </p>
        </div>
        <ConvertDemo
          src="/photos/marina.webp"
          alt="Cliffs above the sea at dusk, with a striped lighthouse."
          name="coast"
          formats={facts.pictureFormats}
        />
      </div>
    </section>
  );
}
