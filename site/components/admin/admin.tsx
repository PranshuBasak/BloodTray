"use client";

import { useEffect, useState } from "react";
import { NewPassword } from "@/components/admin/new-password";
import { Numbers } from "@/components/admin/numbers";
import { SignIn } from "@/components/admin/sign-in";
import { authClient } from "@/lib/admin";

type Step = { at: "looking" | "out" | "stale" | "in" } | { at: "new"; email: string };

/** The form, or the numbers, once it is known whether this browser is signed in. */
export function Admin() {
  const [step, setStep] = useState<Step>({ at: "looking" });

  useEffect(() => {
    let gone = false;
    const auth = authClient();
    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") setStep({ at: "out" });
      if (event === "PASSWORD_RECOVERY") setStep({ at: "new", email: session?.user.email ?? "" });
    });
    void auth.initialize().then(async ({ error }) => {
      const { data } = await auth.getSession();
      if (gone) return;
      // In another browser than the one that asked, the package leaves the code in the address and says nothing.
      const failed = !data.session && (error !== null || new URL(location.href).searchParams.has("code"));
      if (location.search || location.hash) history.replaceState(history.state, "", location.pathname);
      // The link for a new password signs in as well, and may have been noticed first.
      setStep((now) => (now.at === "new" ? now : { at: data.session ? "in" : failed ? "stale" : "out" }));
    });
    return () => {
      gone = true;
      data.subscription.unsubscribe();
    };
  }, []);

  if (step.at === "looking") return <p className="text-muted-foreground">One moment.</p>;
  if (step.at === "new") return <NewPassword email={step.email} onSaved={() => setStep({ at: "in" })} />;
  if (step.at === "in") return <Numbers onSignedOut={() => setStep({ at: "out" })} />;
  return <SignIn stale={step.at === "stale"} onSignedIn={() => setStep({ at: "in" })} />;
}
