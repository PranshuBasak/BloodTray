import type { Metadata, Viewport } from "next";
import { Martian_Mono, Special_Gothic, Special_Gothic_Expanded_One } from "next/font/google";
import { Footer } from "@/components/footer";
import { Metrics } from "@/components/metrics";
import { Taskbar } from "@/components/taskbar";
import "./globals.css";

// Wide for headings, as the arrows of the mark go outwards, and its plain sister for reading. Next.js does
// not know their sizes, so what stands in for them until they are there is in globals.css.
const wide = Special_Gothic_Expanded_One({ variable: "--font-wide", weight: "400", subsets: ["latin"], adjustFontFallback: false, fallback: ["Wide Stand-in", "sans-serif"] });
const text = Special_Gothic({ variable: "--font-text", subsets: ["latin"], adjustFontFallback: false, fallback: ["Text Stand-in", "sans-serif"] });
const martian = Martian_Mono({ variable: "--font-martian", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://traylit.pranshubasak.site"),
  title: "Traylit: sixty small tools in the Windows tray",
  description:
    "Convert a photo, cut a clip, tidy a text. Traylit sits beside the clock in Windows, works on your PC and needs no account.",
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: "Traylit", locale: "en" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#0b0b0e", colorScheme: "dark" };

/** Says at once that scripts run, so that the scenes have their height from the first paint. If the
 * page's own scripts have not come after a while, the scenes become ordinary sections again. */
const LIVE = `(function(d){d.classList.add("live");setTimeout(function(){window.traylit||d.classList.remove("live")},6000)})(document.documentElement)`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`dark ${wide.variable} ${text.variable} ${martian.variable}`}>
      <head>
        {/* The site is dark already, so Dark Reader leaves it as it is. */}
        <meta name="darkreader-lock" />
        <script dangerouslySetInnerHTML={{ __html: LIVE }} />
      </head>
      <body>
        {children}
        <Footer />
        <Taskbar />
        <Metrics />
      </body>
    </html>
  );
}
