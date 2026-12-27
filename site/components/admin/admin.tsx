"use client";

import { useEffect, useState } from "react";
import { Numbers } from "@/components/admin/numbers";
import { SignIn } from "@/components/admin/sign-in";
import { authClient } from "@/lib/admin";

/** The form, or the numbers, once it is known whether this browser is signed in. */
export function Admin() {
  const [now, setNow] = useState<"looking" | "out" | "stale" | "in">("looking");

  useEffect(() => {
    let gone = false;
    const auth = authClient();
    void auth.initialize().then(async ({ error }) => {
      const { data } = await auth.getSession();
      if (gone) return;
      // In another browser than the one that asked, the package leaves the code in the address and says nothing.
      const failed = !data.session && (error !== null || new URL(location.href).searchParams.has("code"));
      if (location.search || location.hash) history.replaceState(history.state, "", location.pathname);
      setNow(data.session ? "in" : failed ? "stale" : "out");
    });
    const { data } = auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setNow("out");
    });
    return () => {
      gone = true;
      data.subscription.unsubscribe();
    };
  }, []);

  if (now === "looking") return <p className="text-muted-foreground">One moment.</p>;
  if (now === "in") return <Numbers onSignedOut={() => setNow("out")} />;
  return <SignIn stale={now === "stale"} />;
}
