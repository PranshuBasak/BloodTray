"use client";

import { type FormEvent, useState } from "react";
import { Mark } from "@/components/mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn } from "@/lib/admin";

const SAID = {
  wrong: "The email or the password is wrong.",
  wait: "Too many tries. Wait a few minutes.",
  failed: "Signing in did not work. Check the connection and try again.",
};

/** For the one person who runs the site. Users are made in Supabase, never here. */
export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const given = new FormData(event.currentTarget);
    setBusy(true);
    setSaid("");
    const answer = await signIn(String(given.get("email")).trim(), String(given.get("password")));
    if (answer === "in") return onSignedIn();
    setSaid(SAID[answer]);
    setBusy(false);
  }

  return (
    <div className="mx-auto grid min-h-[75svh] max-w-sm content-center">
      <Mark className="size-10 text-primary" />
      <h1 className="mt-6 text-3xl">Traylit admin</h1>
      <form onSubmit={submit} method="post" className="mt-8 grid gap-3">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <Input id="email" name="email" type="email" autoComplete="username" required className="h-11 px-3.5" />
        <label htmlFor="password" className="mt-2 text-sm font-medium">
          Password
        </label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-11 px-3.5" />
        <Button type="submit" disabled={busy} className="mt-2 h-11 text-base font-semibold">
          {busy ? "Signing in" : "Sign in"}
        </Button>
      </form>
      <p role="status" className="mt-5 min-h-12 text-sm leading-relaxed text-foreground/85">
        {said}
      </p>
    </div>
  );
}
