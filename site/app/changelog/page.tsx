import { Doc } from "@/components/pages/doc";
import { pageMetadata } from "@/lib/page-metadata";
import { site } from "@/lib/site";
import { byGroup, GROUP_NAMES, GROUPS, planned, working } from "@/lib/tools";

export const metadata = pageMetadata("/changelog", "What is new", "Every version of BloodTray, with what came in it, what is still missing and what is known not to work yet.");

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
          id: "v0-1-0-preview",
          title: "0.1.0 preview",
          body: (
            <>
              <p>December 2026. The first version for everyone.</p>
              <h3>In it</h3>
              <ul>
                {GROUPS.map((group) => (
                  <li key={group}>
                    <strong>
                      {GROUP_NAMES[group]}, {groups[group].length}:
                    </strong>{" "}
                    {groups[group].map((tool) => tool.title).join(", ")}.
                  </li>
                ))}
                <li>A library of everything the app has made, with search, rename, copy and export.</li>
                <li>English and Czech.</li>
                <li>A setup that needs no administrator rights, and a zip for those who would rather not install.</li>
              </ul>
              <h3>Not yet</h3>
              <ul>
                <li>{planned.length} planned tools, such as screen recording, clipping and online media.</li>
                <li>Updates from inside the app, starting quietly with Windows, and a signature that Windows knows.</li>
                <li>Controls that are scrolled out of view cannot be reached with the Tab key.</li>
                <li>Pictures can have at most 67 megapixels.</li>
              </ul>
            </>
          ),
        },
      ]}
    />
  );
}
