"use client";

import { type FormEvent, useRef, useState } from "react";
import { Panel } from "@/components/admin/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendMail, signIn } from "@/lib/admin";

const SAID = {
  wrong: "The email or the password is wrong.",
  wait: "Too many tries. Wait a few minutes.",
  failed: "Signing in did not work. Check the connection and try again.",
  sent: "If that address may sign in, an email is on its way. Open its link in this browser.",
  limit: "Supabase sends two emails an hour. Try again later.",
  unsent: "The email could not be sent. Check the connection and try again.",
};
const STALE = "This link has been used, is too old or was asked for in another browser. Ask for a new one here.";

/** For the one person who runs the site. Users are made in Supabase, never here. */
export function SignIn({ stale, onSignedIn }: { stale: boolean; onSignedIn: () => void }) {
  const [said, setSaid] = useState(stale ? STALE : "");
  const [busy, setBusy] = useState(false);
  const email = useRef<HTMLInputElement>(null);

  async function wait(answer: Promise<keyof typeof SAID | "in">) {
    setBusy(true);
    setSaid("");
    const got = await answer;
    if (got === "in") return onSignedIn();
    setSaid(SAID[got]);
    setBusy(false);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const given = new FormData(event.currentTarget);
    void wait(signIn(String(given.get("email")).trim(), String(given.get("password"))));
  }
  function mail(what: "link" | "reset") {
    if (email.current!.reportValidity()) void wait(sendMail(what, email.current!.value.trim()));
  }

  return (
    <Panel title="BloodTray admin" said={said}>
      <form onSubmit={submit} method="post" className="mt-8 grid gap-3">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <Input ref={email} id="email" name="email" type="email" autoComplete="username" required className="h-11 px-3.5" />
        <label htmlFor="password" className="mt-2 text-sm font-medium">
          Password
        </label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-11 px-3.5" />
        <Button type="submit" disabled={busy} className="mt-2 h-11 text-base font-semibold">
          {busy ? "One moment" : "Sign in"}
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => mail("link")} className="h-11 text-base">
          Email me a sign-in link
        </Button>
        <Button type="button" variant="link" disabled={busy} onClick={() => mail("reset")} className="h-9 justify-self-center px-3 text-sm">
          Forgot password?
        </Button>
      </form>
    </Panel>
  );
}
