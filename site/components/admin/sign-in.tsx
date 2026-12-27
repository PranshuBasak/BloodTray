"use client";

import { type FormEvent, useState } from "react";
import { Mark } from "@/components/mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { askLink } from "@/lib/admin";

const SAID = {
  sent: "If that address may sign in, a link is on its way. Open it in this browser.",
  wait: "Supabase sends two emails an hour. Try again later.",
  failed: "The link could not be sent. Check the connection and try again.",
};

export function SignIn({ stale }: { stale: boolean }) {
  const [said, setSaid] = useState(stale ? "This link has been used, is too old or was asked for in another browser. Ask for a new one here." : "");
  const [busy, setBusy] = useState(false);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setSaid(SAID[await askLink(email)]);
    setBusy(false);
  }

  return (
    <div className="mx-auto grid min-h-[75svh] max-w-sm content-center">
      <Mark className="size-10 text-primary" />
      <h1 className="mt-6 text-3xl">Traylit admin</h1>
      <form onSubmit={ask} className="mt-8 grid gap-3">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <Input id="email" name="email" type="email" autoComplete="email" required className="h-11 px-3.5" />
        <Button type="submit" disabled={busy} className="h-11 text-base font-semibold">
          {busy ? "Sending" : "Send me a link"}
        </Button>
      </form>
      <p role="status" className="mt-5 min-h-12 text-sm leading-relaxed text-foreground/85">
        {said}
      </p>
    </div>
  );
}
