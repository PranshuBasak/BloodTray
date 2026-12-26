import { Convert } from "@/components/sections/convert";
import { Cutout } from "@/components/sections/cutout";
import { Download } from "@/components/sections/download";
import { Hero } from "@/components/sections/hero";
import { Kinds } from "@/components/sections/kinds";
import { Local } from "@/components/sections/local";
import { Numbers } from "@/components/sections/numbers";
import { Opening } from "@/components/sections/opening";
import { Tools } from "@/components/sections/tools";
import { Taskbar } from "@/components/taskbar";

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
      <Taskbar />
    </>
  );
}
