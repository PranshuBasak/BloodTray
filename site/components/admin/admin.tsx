"use client";

import { useEffect, useState } from "react";
import { Numbers } from "@/components/admin/numbers";
import { SignIn } from "@/components/admin/sign-in";
import { authClient } from "@/lib/admin";

/** The form, or the numbers, once it is known whether this browser is signed in. */
export function Admin() {
  const [now, setNow] = useState<"looking" | "out" | "in">("looking");

  useEffect(() => {
    let gone = false;
    const auth = authClient();
    void auth.getSession().then(({ data }) => {
      if (!gone) setNow(data.session ? "in" : "out");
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
  return <SignIn onSignedIn={() => setNow("in")} />;
}
