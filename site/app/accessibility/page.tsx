import { Doc } from "@/components/pages/doc";
import { pageMetadata } from "@/lib/page-metadata";
import { creator, site } from "@/lib/site";

export const metadata = pageMetadata("/accessibility", "Accessibility", "What this website does so that everyone can use it, what is known to be missing in the app, and whom to tell.");

export default function Accessibility() {
  return (
    <Doc
      title="Accessibility"
      updated={site.updated}
      intro={<p>The page moves a lot. It should still work for you if you see it differently, use no mouse, or would rather it stood still.</p>}
      sections={[
        {
          id: "website",
          title: "This website",
          body: (
            <>
              <p>The aim is level AA of the Web Content Accessibility Guidelines 2.2. So:</p>
              <ul>
                <li>If your system asks for less motion, nothing moves by itself and no scene holds the page.</li>
                <li>Everything can be reached and used with the keyboard, and the focus is always visible.</li>
                <li>Text has a contrast of at least 4.5 to 1, also where it stands over moving light.</li>
                <li>The effects are decoration. Their content is there as text, and without JavaScript too.</li>
                <li>It can be enlarged to twice its size without losing words.</li>
              </ul>
              <p>This is checked by automatic tests and by hand. It has not been audited by an outside expert.</p>
            </>
          ),
        },
        {
          id: "app",
          title: "The app",
          body: (
            <p>
              The app is not as far. It has a high contrast and works in good part with the keyboard, but controls that are
              scrolled out of view cannot be reached with the Tab key, and it has not been tested with a screen reader.
            </p>
          ),
        },
        {
          id: "tell",
          title: "Something is in your way?",
          body: (
            <p>
              Please say so: <a href={`mailto:${creator.email}`}>{creator.email}</a> or{" "}
              <a href={site.issues}>on GitHub</a>. What you were trying to do and what you use is enough.
            </p>
          ),
        },
      ]}
    />
  );
}
