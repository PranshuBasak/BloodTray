import { Doc } from "@/components/pages/doc";
import { pageMetadata } from "@/lib/page-metadata";
import { site } from "@/lib/site";

export const metadata = pageMetadata("/licences", "Licences and credits", "Whose work BloodTray and this website build on: QUANT, Blood, U-2-Net, ONNX Runtime, vgpu, the fonts, the photos and more.");

type Row = [what: string, href: string, licence: string, by: string];

const APP: Row[] = [
  ["QUANT", site.quant, "MIT", "noqter and QUANT contributors"],
  ["Blood", site.blood, "MIT, with notices of its own", "the Blood authors"],
  ["U-2-Net (u2netp)", "https://github.com/xuebinqin/U-2-Net", "Apache 2.0", "Xuebin Qin and others"],
  ["rembg, for the model as a file", "https://github.com/danielgatis/rembg", "MIT", "Daniel Gatis"],
  ["ONNX Runtime", "https://github.com/microsoft/onnxruntime", "MIT", "Microsoft"],
  ["C++/WinRT", "https://github.com/microsoft/cppwinrt", "MIT", "Microsoft"],
  ["Spleeter, downloaded when used", "https://github.com/deezer/spleeter", "MIT", "Deezer"],
  ["yt-dlp, downloaded when used", "https://github.com/yt-dlp/yt-dlp", "Unlicense, with parts under GPLv3 and others", "the yt-dlp contributors"],
  ["Node.js, downloaded when used", "https://nodejs.org", "MIT, and those of its parts", "the Node.js contributors"],
  ["WinDivert, downloaded when used", "https://github.com/basil00/WinDivert", "LGPLv3 or GPLv2", "basil00"],
  ["Video Codec SDK header", "https://developer.nvidia.com/video-codec-sdk", "MIT", "NVIDIA"],
];

const WEB: Row[] = [
  ["vgpu, and its fluid example", "https://vgpu.sh", "MIT", "Vercel, Inc."],
  ["three.js", "https://threejs.org", "MIT", "three.js authors"],
  ["GSAP", "https://gsap.com", "Standard no-charge licence", "Webflow"],
  ["Next.js and React", "https://nextjs.org", "MIT", "Vercel, Meta"],
  ["shadcn/ui", "https://ui.shadcn.com", "MIT", "shadcn"],
  ["Cover Flow", "https://www.affectui.com/components/cover-flow", "MIT", "affectUI"],
  ["Image compare", "https://bencho.dev/blocks/image-compare", "MIT", "Lorenzo Cabra"],
  ["Text scramble", "https://beui.dev", "MIT", "beUI"],
  ["Pictures of QUANT’s pages, on the page that compares", site.quant, "MIT", "noqter and QUANT contributors"],
  ["Blood’s grammar, for colours in the course’s code", site.blood, "MIT, with notices of its own", "the Blood authors"],
  ["MDX, Shiki and Rehype Pretty Code", "https://mdxjs.com", "MIT", "their authors"],
  ["Border beam", "https://libraries.dev/beam", "MIT", "Jakub Antalik"],
  ["Accordion", "https://transitions.dev/transitions/accordion/", "Free to use in a site", "Jakub Antalik"],
  ["Schibsted Grotesk", "https://github.com/schibsted/schibsted-grotesk", "SIL Open Font License 1.1", "Schibsted"],
  ["Martian Mono", "https://github.com/evilmartians/mono", "SIL Open Font License 1.1", "Evil Martians"],
];

const file = (name: string) => `https://commons.wikimedia.org/wiki/File:${name}`;
const PHOTOS: Row[] = [
  ["Kingfisher", file("Eisvogel_kingfisher.jpg"), "CC0", "Frank-2.0"],
  ["Lighthouse at night", file("Lighthouse_at_night_(Unsplash).jpg"), "CC0", "Janus Y"],
  ["La Marina lighthouse", file("La_Marina_Lighthouse_cliffside_(Unsplash).jpg"), "CC0", "Dan Gold"],
  ["Clouds in a mountain lake", file("Clouds_mirrored_in_a_mountain_lake_(Unsplash).jpg"), "CC0", "Ales Krivec"],
  ["Lighthouse under the Milky Way", file("LIGHTHOUSE_between_Milkyway_(Unsplash).jpg"), "CC0", "Robert Wiedemann"],
  ["Whiteford lighthouse", file("The_Whiteford_Lighthouse_(Unsplash).jpg"), "CC0", "Alfonso Ninguno"],
  ["Red fox", file("Red_fox_(2230731).jpg"), "CC0", "a Pixabay user"],
  ["Park in Quebec City", file("Snow-covered_park_at_night_in_Quebec_City.jpg"), "CC0", "Wilfredo Rodríguez"],
];

const List = ({ rows }: { rows: Row[] }) => (
  <table>
    <thead className="max-sm:sr-only">
      <tr>
        <th scope="col">What</th>
        <th scope="col">Licence</th>
        <th scope="col">By</th>
      </tr>
    </thead>
    <tbody>
      {rows.map(([what, href, licence, by]) => (
        <tr key={what} className="max-sm:block max-sm:border-b max-sm:py-3 max-sm:[&>td]:block max-sm:[&>td]:border-0 max-sm:[&>td]:py-0.5">
          <td>
            <a href={href}>{what}</a>
          </td>
          <td>{licence}</td>
          <td>{by}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

export default function Licences() {
  return (
    <Doc
      title="Licences and credits"
      intro={<p>BloodTray is under the MIT licence, and so is this website. Both stand on the work of many others. Thank you.</p>}
      sections={[
        {
          id: "app",
          title: "The app",
          body: (
            <>
              <List rows={APP} />
              <p>The full texts are in the folder “licences” of the download.</p>
            </>
          ),
        },
        {
          id: "website",
          title: "This website",
          body: (
            <>
              <List rows={WEB} />
              <p>
                What was changed in each, and the texts, are in{" "}
                <a href={`${site.source}/blob/main/site/THIRD_PARTY.md`}>THIRD_PARTY.md</a>.
              </p>
            </>
          ),
        },
        {
          id: "photos",
          title: "The photos",
          body: (
            <>
              <p>All are free of rights, from Wikimedia Commons. They need no credit, but deserve it.</p>
              <List rows={PHOTOS} />
            </>
          ),
        },
        {
          id: "names",
          title: "Names",
          body: <p>Windows is a trademark of Microsoft. Other names belong to their owners. None of them has a part in BloodTray or stands behind it.</p>,
        },
      ]}
    />
  );
}
