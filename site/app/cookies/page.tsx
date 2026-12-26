import { Doc } from "@/components/pages/doc";
import { counts } from "@/lib/metrics";
import { pageMetadata } from "@/lib/page-metadata";
import { site } from "@/lib/site";

export const metadata = pageMetadata("/cookies", "Cookies", "This website sets no cookies, which is why it does not ask you about them. What it can store, and only if you ask for it.");

export default function Cookies() {
  return (
    <Doc
      title="Cookies"
      updated={site.updated}
      intro={<p>This website sets none. That is why no banner asked you about them.</p>}
      sections={[
        {
          id: "stored",
          title: "What can be stored",
          body: counts ? (
            <>
              <p>One note, and only if you ask for it:</p>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">What for</th>
                    <th scope="col">How long</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>traylit-do-not-count</td>
                    <td>
                      Remembers that you switched counting off on the <a href="/privacy#counting">privacy page</a>. It is in
                      the browser&apos;s local storage and is never sent anywhere.
                    </td>
                    <td>Until you switch it on again or clear the browser&apos;s data</td>
                  </tr>
                </tbody>
              </table>
            </>
          ) : (
            <p>Nothing.</p>
          ),
        },
        {
          id: "others",
          title: "Cookies of others",
          body: (
            <p>
              No other company&apos;s script, font, video or button is on this site, so none can set a cookie here. Sites
              that you go to from here, such as GitHub, have their own rules.
            </p>
          ),
        },
      ]}
    />
  );
}
