import type { Metadata, Viewport } from "next";
import { Martian_Mono, Schibsted_Grotesk } from "next/font/google";
import { ConsentNote } from "@/components/consent";
import { Footer } from "@/components/footer";
import { PublicOnly } from "@/components/public-only";
import { Taskbar } from "@/components/taskbar";
import { Tracker } from "@/components/tracker";
import "./globals.css";

const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });
const martian = Martian_Mono({ variable: "--font-martian", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://bloodtray.pranshubasak.site"),
  title: "BloodTray: 103 small tools in the Windows tray",
  description:
    "Convert a photo, cut a clip, record the screen. BloodTray sits beside the clock in Windows, works on your PC and needs no account.",
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: "BloodTray", locale: "en" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#0b0b0e", colorScheme: "dark" };

/** Says at once that scripts run, so that the scenes have their height from the first paint. If the
 * page's own scripts have not come after a while, the scenes become ordinary sections again. */
const LIVE = `(function(d){d.classList.add("live");setTimeout(function(){window.bloodtray||d.classList.remove("live")},6000)})(document.documentElement)`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`dark ${schibsted.variable} ${martian.variable}`}>
      <head>
        {/* The site is dark already, so Dark Reader leaves it as it is. */}
        <meta name="darkreader-lock" />
        <script dangerouslySetInnerHTML={{ __html: LIVE }} />
      </head>
      <body>
        {children}
        <PublicOnly>
          <Footer />
          <Taskbar />
          <ConsentNote />
        </PublicOnly>
        <Tracker />
      </body>
    </html>
  );
}
