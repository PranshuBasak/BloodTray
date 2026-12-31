import { Doc } from "@/components/pages/doc";
import { pageMetadata } from "@/lib/page-metadata";
import { creator, site } from "@/lib/site";

export const metadata = pageMetadata("/terms", "Terms of use", "The terms for using the BloodTray app and this website: free under the MIT licence, without a warranty, with a few fair rules.");

const Mail = () => <a href={`mailto:${creator.email}`}>{creator.email}</a>;

export default function Terms() {
  return (
    <Doc
      title="Terms of use"
      updated={site.updated}
      intro={<p>BloodTray is free and open. Use it for what you like, keep copies of files you care about, and don&apos;t expect a guarantee.</p>}
      sections={[
        {
          id: "about",
          title: "About these terms",
          body: (
            <p>
              They cover the BloodTray app and this website ({site.url}). Both are offered by {creator.name}, an individual
              developer in India (“I”). By using either you accept them. If you don&apos;t, please don&apos;t use them.
            </p>
          ),
        },
        {
          id: "app",
          title: "The app",
          body: (
            <>
              <p>
                BloodTray is under the <a href={`${site.source}/blob/main/LICENSE`}>MIT licence</a>. You may use, copy,
                change, share and even sell it, at home and at work, as long as the copyright notice and the licence stay
                with it. If these terms and that licence disagree about the software, the licence counts.
              </p>
              <p>
                Tools can change or disappear, and I may stop working on it at any time. What you have downloaded keeps
                working, but for the tools that depend on a service on the internet.
              </p>
              <p>
                You decide what you download, record and share with it. Save only what you may save, and record nobody
                without their knowledge where the law asks for it.
              </p>
            </>
          ),
        },
        {
          id: "download",
          title: "Downloading it safely",
          body: (
            <p>
              The program is not signed yet, so Windows may warn you. Get it only from{" "}
              <a href="/#download">this website</a> or its <a href={`${site.source}/releases`}>GitHub page</a>, and compare
              the SHA-256 if you want to be sure. I cannot vouch for copies from anywhere else.
            </p>
          ),
        },
        {
          id: "files",
          title: "Your files",
          body: (
            <>
              <p>They stay yours, and so do the results. BloodTray is made not to change your originals. Keep a backup of anything important all the same.</p>
              <p>
                Work only on files you have the right to use. That goes for music, films, photos of other people and
                protected documents too.
              </p>
            </>
          ),
        },
        {
          id: "others",
          title: "Parts by others",
          body: (
            <p>
              BloodTray builds on the work of others, first of all <a href={site.quant}>QUANT</a>. Their licences are on the{" "}
              <a href="/licences">licences page</a> and in the download, and they count for those parts. Programs you
              install yourself, such as ffmpeg, come with their own terms.
            </p>
          ),
        },
        {
          id: "website",
          title: "The website",
          body: (
            <>
              <p>Please don&apos;t:</p>
              <ul>
                <li>attack or overload it, or try to get into the services behind it;</li>
                <li>send made-up visits to its counter;</li>
                <li>pass BloodTray off as your own work, or suggest that I stand behind something I don&apos;t.</li>
              </ul>
              <p>You are welcome to link to it, quote it and show screenshots.</p>
            </>
          ),
        },
        {
          id: "warranty",
          title: "No warranty, and limits of liability",
          body: (
            <>
              <p>
                The app and the website are provided “as is”, without a warranty of any kind, stated or implied. That
                includes that they fit a purpose, are free of errors or are always available.
              </p>
              <p>
                As far as the law allows, neither I nor the authors of the parts are liable for damage that comes from
                using them or from not being able to, such as lost data or lost profit. Nothing here limits liability that
                the law does not let anyone limit, and you keep the consumer rights of the country you live in.
              </p>
            </>
          ),
        },
        {
          id: "law",
          title: "Changes and the law that applies",
          body: (
            <p>
              When these terms change, so does the date at the top. The laws of India apply, and its courts decide, unless
              the law where you live gives you the right to your own.
            </p>
          ),
        },
        {
          id: "contact",
          title: "Questions",
          body: (
            <p>
              Write to <Mail />.
            </p>
          ),
        },
      ]}
    />
  );
}
