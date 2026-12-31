import { Doc } from "@/components/pages/doc";
import { pageMetadata } from "@/lib/page-metadata";
import { creator, site } from "@/lib/site";

export const metadata = pageMetadata("/contact", "Contact", "How to report a problem with BloodTray, suggest a tool, tell about a security hole or write to its maker.");

const Mail = () => <a href={`mailto:${creator.email}`}>{creator.email}</a>;

export default function Contact() {
  return (
    <Doc
      title="Contact"
      intro={<p>One person makes BloodTray and reads what you send. An answer can take a few days.</p>}
      sections={[
        {
          id: "problem",
          title: "Something does not work",
          body: (
            <>
              <p>
                <a href={site.issues}>Open an issue on GitHub</a>. It helps to know your version of Windows, the tool, the
                kind of file, and what the app said. Issues are public, so leave out private files and names.
              </p>
              <p>
                No GitHub account? Write to <Mail />.
              </p>
            </>
          ),
        },
        {
          id: "security",
          title: "A security hole",
          body: (
            <p>
              Please do not open an issue for it. Write to <Mail /> with how to reproduce it, so that it can be fixed
              before it is public.
            </p>
          ),
        },
        {
          id: "data",
          title: "Your data, or a legal question",
          body: (
            <p>
              Write to <Mail />. What is kept, and for how long, is on the <a href="/privacy">privacy page</a>.
            </p>
          ),
        },
        {
          id: "maker",
          title: "The maker",
          body: (
            <p>
              {creator.name}, India. Also on <a href={creator.linkedin}>LinkedIn</a>, <a href={creator.x}>X</a> and{" "}
              <a href={creator.github}>GitHub</a>. More on the <a href="/creator">creator page</a>.
            </p>
          ),
        },
      ]}
    />
  );
}
