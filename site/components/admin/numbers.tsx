"use client";

import { useEffect, useState } from "react";
import { Bars } from "@/components/admin/bars";
import { List } from "@/components/admin/list";
import { Mark } from "@/components/mark";
import { Button } from "@/components/ui/button";
import { authClient, bars, change, countryName, fetchReport, per100, type Report } from "@/lib/admin";

const TIMES: [name: string, days: number | null][] = [
  ["7 days", 7],
  ["30 days", 30],
  ["All", null],
];
const YES = "Only visitors who accepted cookies.";
const signOut = () => authClient().signOut({ scope: "local" });

export function Numbers({ onSignedOut }: { onSignedOut: () => void }) {
  const [days, setDays] = useState<number | null>(7);
  const [tries, setTries] = useState(0);
  const [answer, setAnswer] = useState<{ to: string; got: Report | "not-admin" | "failed" } | null>(null);
  const question = `${days} ${tries}`;
  const waiting = answer?.to !== question;

  useEffect(() => {
    let gone = false;
    void (async () => {
      const { data } = await authClient().getSession();
      const got = data.session ? await fetchReport(data.session.access_token, days) : "signed-out";
      if (gone) return;
      if (got !== "signed-out") return setAnswer({ to: question, got });
      await signOut();
      onSignedOut();
    })();
    return () => {
      gone = true;
    };
  }, [days, question, onSignedOut]);

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <h1 className="mr-auto flex items-center gap-3 text-2xl">
          <Mark className="size-6 text-primary" />
          BloodTray admin
        </h1>
        <div role="group" aria-label="Time" className="flex rounded-lg border bg-card p-1">
          {TIMES.map(([name, length]) => (
            <Button key={name} variant="ghost" aria-pressed={days === length} onClick={() => setDays(length)} className="h-9 px-3.5 text-muted-foreground aria-pressed:bg-secondary aria-pressed:text-foreground dark:aria-pressed:hover:bg-secondary">
              {name}
            </Button>
          ))}
        </div>
        <Button variant="ghost" onClick={signOut} className="h-9 px-3 text-muted-foreground">
          Sign out
        </Button>
      </header>
      <div aria-busy={waiting} className={waiting && answer ? "opacity-60" : undefined}>
        {!answer ? (
          <p className="mt-12 text-muted-foreground">Asking for the numbers.</p>
        ) : answer.got === "not-admin" ? (
          <p className="mt-12">This account cannot see the numbers.</p>
        ) : answer.got === "failed" ? (
          <div className="mt-12">
            <p>The numbers did not come.</p>
            <Button variant="secondary" onClick={() => setTries(tries + 1)} className="mt-4 h-10 px-4">
              Try again
            </Button>
          </div>
        ) : (
          <Shown report={answer.got} />
        )}
      </div>
    </>
  );
}

function Shown({ report }: { report: Report }) {
  const { now, before } = report;
  const figures: [name: string, value: string, compared: string | null, note?: string][] = [
    ["Page views", now.views.toLocaleString("en"), change(now.views, before?.views)],
    ["Download clicks", now.downloads.toLocaleString("en"), change(now.downloads, before?.downloads)],
    ["Clicks per 100 views", per100(now.downloads, now.views), before && before.views ? `${per100(before.downloads, before.views)} before` : null],
    ["Accepted cookies", now.visitors.toLocaleString("en"), change(now.visitors, before?.visitors), "visitors"],
  ];
  const drawn = bars(report.days);
  const by = report.days.length > 62 ? "by week" : "by day";
  const rows = (all: Report["pages"], unknown = "Unknown") => all.map(({ name, count }) => ({ name: name || unknown, values: [count] }));
  return (
    <>
      <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
        {figures.map(([name, value, compared, note]) => (
          <div key={name} className="flex flex-col bg-card p-4 md:p-6">
            <dt className="text-sm text-muted-foreground">{name}</dt>
            <dd className="mt-2 text-4xl font-semibold tracking-[-0.03em] md:text-5xl">{value}</dd>
            <dd className="mt-2 min-h-5 text-sm text-muted-foreground">{compared ?? note}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-muted-foreground">
        {before ? "Compared with the same length of time before. " : ""}Days are those of India.
      </p>
      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <Bars title={`Page views ${by}`} unit="Views" bars={drawn.map(({ label, views }) => ({ label, value: views }))} />
        <Bars title={`Download clicks ${by}`} unit="Clicks" bars={drawn.map(({ label, downloads }) => ({ label, value: downloads }))} />
      </div>
      <div className="mt-14 grid items-start gap-x-10 gap-y-12 lg:grid-cols-2">
        <List title="Where people came from" heads={["Visits"]} rows={rows(report.sources)} note="A label in a link counts for everyone. Other sites are known only from visitors who accepted cookies." />
        <List title="Top pages" heads={["Views"]} rows={rows(report.pages)} />
        <List title="Countries" heads={["Visits", "Downloads"]} rows={report.countries.map(({ name, visits, downloads }) => ({ name: countryName(name), values: [visits, downloads] }))} note="Visits only of visitors who accepted cookies, downloads of everyone." />
        <List title="Devices" heads={["Visits"]} rows={rows(report.devices)} note={YES} />
        <List title="Downloads by version" heads={["Clicks"]} rows={rows(report.versions)} />
      </div>
    </>
  );
}
