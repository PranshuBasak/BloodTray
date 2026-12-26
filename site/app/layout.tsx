import type { Metadata, Viewport } from "next";
import { Martian_Mono, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${schibsted.variable} ${martian.variable}`}>
      <body>{children}</body>
    </html>
  );
}
