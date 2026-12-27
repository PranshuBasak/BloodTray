"use client";

import { type FormEvent, useState } from "react";
import { Panel } from "@/components/admin/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { savePassword } from "@/lib/admin";

const SAID = {
  same: "That is the old password. Choose another one.",
  weak: "That password is too easy to guess. Choose another one.",
  failed: "The password was not saved. Check the connection and try again.",
};

export function NewPassword({ email, onSaved }: { email: string; onSaved: () => void }) {
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const given = new FormData(event.currentTarget);
    setBusy(true);
    setSaid("");
    const answer = await savePassword(String(given.get("password")));
    if (answer === "saved") return onSaved();
    setSaid(SAID[answer]);
    setBusy(false);
  }

  return (
    <Panel title="Choose a new password" said={said}>
      <form onSubmit={submit} method="post" className="mt-8 grid gap-3">
        <p className="text-sm text-muted-foreground">For {email}. At least 12 characters.</p>
        {/* Tells a password manager whose password it is to keep. */}
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
        <label htmlFor="password" className="mt-2 text-sm font-medium">
          New password
        </label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required autoFocus className="h-11 px-3.5" />
        <Button type="submit" disabled={busy} className="mt-2 h-11 text-base font-semibold">
          {busy ? "Saving" : "Save password"}
        </Button>
      </form>
    </Panel>
  );
}
