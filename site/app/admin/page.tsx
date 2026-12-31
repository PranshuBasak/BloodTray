import type { Metadata } from "next";
import { Admin } from "@/components/admin/admin";
import { counts } from "@/lib/track";

export const metadata: Metadata = {
  title: "Admin | BloodTray",
  description: "The numbers of this website, for the person who runs it.",
  alternates: { canonical: "/admin" },
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <main className="wide max-w-[1240px] py-8 md:py-12">
      {counts ? <Admin /> : <p>This build counts nothing, so there is nothing to show.</p>}
      <noscript>
        <p>Signing in needs JavaScript.</p>
      </noscript>
    </main>
  );
}
