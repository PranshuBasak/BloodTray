import Link from "next/link";

import { Doc } from "@/components/pages/doc";
import { pageMetadata } from "@/lib/page-metadata";
import { site } from "@/lib/site";
import { byGroup, GROUP_NAMES, GROUPS, working } from "@/lib/tools";

export const metadata = pageMetadata("/changelog", "What is new", "Every version of BloodTray, with what came in it and what is known not to work yet.");

export default function Changelog() {
  const groups = byGroup(working);
  return (
    <Doc
      title="What is new"
      intro={
        <p>
          Every version of BloodTray. The downloads are <a className="underline decoration-primary-ink underline-offset-4" href={`${site.source}/releases`}>on GitHub</a>.
        </p>
      }
      sections={[
        {
          id: "v1-1-0",
          title: "1.1.0",
          body: (
            <>
              <p>
                January 2027. The same {working.length} tools, and many of them faster. <Link className="underline decoration-primary-ink underline-offset-4" href="/compare">How fast, beside QUANT</Link>.
              </p>
              <h3>Faster</h3>
              <ul>
                <li>Pictures: blur, sharpen, turning and the colour filters use every core of the processor, and so does saving a PNG.</li>
                <li>Text: counting words and changing case work on 32 characters at a time.</li>
                <li>Files: the disk map lists folders with eight threads, and the search for duplicates reads six files at once.</li>
                <li>Video: a GIF reads only the part of the video that it needs.</li>
              </ul>
              <h3>Lighter</h3>
              <ul>
                <li>Hidden beside the clock, it gives its memory back to Windows and does next to nothing until you need it.</li>
              </ul>
              <h3>Under the hood</h3>
              <ul>
                <li>Made with Blood 0.0.29.</li>
              </ul>
              <h3>Good to know</h3>
              <ul>
                <li>With its window open, BloodTray still needs more memory than QUANT.</li>
                <li>To update, run the new setup over the old version. Your settings and results stay.</li>
              </ul>
            </>
          ),
        },
        {
          id: "v1-0-0",
          title: "1.0.0",
          body: (
            <>
              <p>The first full version, under a new name: Traylit is now BloodTray.</p>
              <h3>New</h3>
              <ul>
                <li>43 more tools, which makes {working.length}.</li>
                <li>Screen recording, and clips of what has just happened.</li>
                <li>Downloads from YouTube, TikTok, Twitch, Kick, Instagram, Streamable, Dailymotion and X.</li>
                <li>A mixer for each program, a voice changer, a voice recorder and a page for the microphone.</li>
                <li>Screenshots, text read from the screen, a live translator, display colours, an auto clicker, and a cover that hides the screen from captures.</li>
                <li>A map of the drive, an uninstaller, a search for duplicates, recovery of deleted files, and a sorter that can take back what it did.</li>
                <li>Your phone as touchpad, microphone, camera, speaker or second screen, with files and the clipboard shared over your own Wi-Fi.</li>
                <li>A speed test, a bandwidth limiter, and a link to a file that works once.</li>
                <li>It can start with Windows, and its window comes back to where it was.</li>
                <li>Blood red instead of green.</li>
              </ul>
              <h3>If you had Traylit</h3>
              <p>
                The setup replaces it. BloodTray takes over your settings, and your results stay where they are.
              </p>
              <h3>All tools</h3>
              <ul>
                {GROUPS.map((group) => (
                  <li key={group}>
                    <strong>
                      {GROUP_NAMES[group]}, {groups[group].length}:
                    </strong>{" "}
                    {groups[group].map((tool) => tool.title).join(", ")}.
                  </li>
                ))}
              </ul>
              <h3>Good to know</h3>
              <ul>
                <li>Screen recording, the phone tools and the limiter have run on few PCs so far.</li>
                <li>Video sites change often. When a download stops working, a new version of BloodTray has to bring a newer yt-dlp.</li>
                <li>There are no updates from inside the app yet, and no signature that Windows knows.</li>
                <li>Controls that are scrolled out of view cannot be reached with the Tab key.</li>
                <li>Pictures can have at most 67 megapixels.</li>
              </ul>
            </>
          ),
        },
        {
          id: "v0-1-0-preview",
          title: "0.1.0 preview",
          body: (
            <>
              <p>December 2026. The first version for everyone, called Traylit.</p>
              <h3>In it</h3>
              <ul>
                <li>60 tools for images, video, audio, text and time.</li>
                <li>A library of everything the app has made, with search, rename, copy and export.</li>
                <li>English and Czech.</li>
                <li>A setup that needs no administrator rights, and a zip for those who would rather not install.</li>
              </ul>
            </>
          ),
        },
      ]}
    />
  );
}
