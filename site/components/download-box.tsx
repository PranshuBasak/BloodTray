"use client";

import { BorderBeam } from "border-beam";
import { ArrowDown, Check, Link as LinkIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { wantsStill } from "@/lib/motion";
import { downloadState, megabytes, release } from "@/lib/release";

const never = () => () => {};

const Other = ({ href, children }: { href: string; children: string }) => (
  <a href={href} data-track="download_click" className="text-foreground underline decoration-primary-ink underline-offset-4 hover:text-primary-ink">
    {children}
  </a>
);

/** The button that gives the setup, or what there is to say in its place. */
export function DownloadBox() {
  // The page is the same file for everyone, so it learns only in the browser where it is.
  const agent = useSyncExternalStore(never, () => navigator.userAgent, () => "");
  const still = useSyncExternalStore(never, wantsStill, () => true);
  const [copied, setCopied] = useState(false);
  const state = downloadState(release, agent);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2400);
    return () => clearTimeout(timer);
  }, [copied]);

  if (state === "soon" || !release) return <p className="text-lg font-medium">The first preview comes out soon.</p>;
  if (state === "not-windows") {
    return (
      <div className="flex flex-col items-center gap-5">
        <p className="text-lg font-medium">BloodTray is for Windows 10 and 11.</p>
        <Button
          data-track="copy_link"
          className="h-12 px-6 text-base font-semibold"
          onClick={() => void navigator.clipboard.writeText(`${location.origin}/`).then(() => setCopied(true))}
        >
          {copied ? <Check aria-hidden="true" /> : <LinkIcon aria-hidden="true" />}
          {copied ? "Copied" : "Copy the link for later"}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-5">
      <BorderBeam size="pulse-outside" colorVariant="forest" staticColors active={!still} borderRadius={10}>
        <Button asChild className="h-14 rounded-[10px] px-8 text-lg font-semibold">
          <a href={release.url} data-track="download_click">
            <ArrowDown aria-hidden="true" className="size-5" />
            Download BloodTray
          </a>
        </Button>
      </BorderBeam>
      <p className="text-center text-sm leading-relaxed text-muted-foreground">
        Version {release.version}, {megabytes(release.bytes)}, 64-bit. Installs without administrator rights.
        <br />
        Rather not install? Take the <Other href={release.zip.url}>zip</Other>, or see both on <Other href={release.page}>GitHub</Other>.
      </p>
      <p className="max-w-full font-mono text-[0.6875rem] break-all text-muted-foreground">SHA-256 {release.sha256}</p>
    </div>
  );
}
