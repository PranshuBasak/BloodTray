import { Convert } from "@/components/sections/convert";
import { Cutout } from "@/components/sections/cutout";
import { Download } from "@/components/sections/download";
import { Hero } from "@/components/sections/hero";
import { Kinds } from "@/components/sections/kinds";
import { Local } from "@/components/sections/local";
import { Numbers } from "@/components/sections/numbers";
import { Opening } from "@/components/sections/opening";
import { Tools } from "@/components/sections/tools";
import { release } from "@/lib/release";

const about = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "BloodTray",
  description: "103 small tools in the Windows tray: convert a photo, cut a clip, record the screen.",
  url: "https://bloodtray.pranshubasak.site",
  operatingSystem: "Windows 10, Windows 11",
  applicationCategory: "UtilitiesApplication",
  author: { "@type": "Person", name: "Pranshu Basak", url: "https://www.pranshubasak.site" },
  isBasedOn: "https://github.com/noqter/QUANT",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  license: "https://opensource.org/license/mit",
  ...(release && { softwareVersion: release.version, downloadUrl: release.url }),
};

export default function Page() {
  return (
    <>
      <main>
        <Hero />
        <Opening />
        <Kinds />
        <Cutout />
        <Convert />
        <Local />
        <Numbers />
        <Tools />
        <Download />
      </main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about) }} />
    </>
  );
}
