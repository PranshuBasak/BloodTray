import { Doc } from "@/components/pages/doc";
import { pageMetadata } from "@/lib/page-metadata";
import { creator, site } from "@/lib/site";

export const metadata = pageMetadata("/creator", "Pranshu Basak", "The maker of BloodTray: a full-stack developer and CRM systems architect from India, with other projects and where to find them.");

const person = {
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  mainEntity: {
    "@type": "Person",
    name: creator.name,
    jobTitle: "Full-stack developer",
    url: creator.portfolio,
    sameAs: [creator.github, creator.linkedin, creator.x, creator.blog],
  },
};

export default function Creator() {
  return (
    <>
      <Doc
        title={creator.name}
        intro={<p>Full-stack developer and CRM systems architect from India, and the maker of BloodTray.</p>}
        sections={[
          {
            id: "work",
            title: "What I do",
            body: (
              <>
                <p>
                  I build enterprise software, most of it around Creatio CRM: business processes, integrations between
                  systems, and the interfaces people use them through. I work in C#, TypeScript, JavaScript, React and SQL.
                </p>
                <p>I like solutions that are simple, reliable and effective. BloodTray is the same idea in a small window.</p>
              </>
            ),
          },
          {
            id: "bloodtray",
            title: "Why I made BloodTray",
            body: (
              <p>
                To see what <a href={site.blood}>Blood</a>, a brand-new language, can do in a real app, by rebuilding{" "}
                <a href={site.quant}>QUANT</a> in it. <a href="/about#why">The whole story is on the About page</a>.
              </p>
            ),
          },
          {
            id: "projects",
            title: "Other things I made",
            body: (
              <ul>
                <li>
                  <a href="https://hottake.pranshubasak.site">HotTake</a>: party games for a laptop, with every phone as a
                  controller.
                </li>
                <li>
                  <a href="https://datatools.pranshubasak.site">DataTools</a>: splits, joins and converts Excel and CSV
                  files in the browser.
                </li>
                <li>
                  <a href={creator.blog}>Basak Speaks</a>: my blog about software, security and what I learn on the way.
                </li>
                <li>
                  <a href={creator.portfolio}>My portfolio</a> has the rest.
                </li>
              </ul>
            ),
          },
          {
            id: "find",
            title: "Where to find me",
            body: (
              <ul>
                <li>
                  <a href={creator.github}>GitHub</a>
                </li>
                <li>
                  <a href={creator.linkedin}>LinkedIn</a>
                </li>
                <li>
                  <a href={creator.x}>X</a>
                </li>
                <li>
                  <a href={`mailto:${creator.email}`}>{creator.email}</a>
                </li>
              </ul>
            ),
          },
        ]}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(person) }} />
    </>
  );
}
