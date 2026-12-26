import { CookieChoice } from "@/components/cookie-choice";
import { Doc } from "@/components/pages/doc";
import { pageMetadata } from "@/lib/page-metadata";
import { site } from "@/lib/site";
import { counts } from "@/lib/track";

export const metadata = pageMetadata("/cookies", "Cookies", "The three cookies this website can set, what each is for, how long it stays, and where to change your choice at any time.");

const COOKIES = [
  ["tl_consent", "Remembers your choice, so that you are not asked again.", "Essential", "12 months"],
  ["tl_vid", "A random number for your browser, so that a second visit is seen as one.", "Only with your OK", "12 months"],
  ["tl_sid", "A random number that holds the pages of one visit together.", "Only with your OK", "30 minutes after your last click"],
];

export default function Cookies() {
  return (
    <Doc
      title="Cookies"
      updated={site.updated}
      intro={
        <p>
          {counts
            ? "Three at most, all from this website itself. Two of them only if you say yes, and none before you choose."
            : "This website sets none at the moment."}
        </p>
      }
      sections={[
        {
          id: "choice",
          title: "Your choice",
          body: counts ? (
            <>
              <p>Change it here at any time. Switching it off deletes both numbers from your browser at once.</p>
              <CookieChoice />
            </>
          ) : (
            <p>There is nothing to choose, as nothing is set.</p>
          ),
        },
        ...(counts
          ? [
              {
                id: "list",
                title: "The cookies",
                body: (
                  <>
                    <table>
                      <thead className="max-sm:sr-only">
                        <tr>
                          <th scope="col">Name</th>
                          <th scope="col">What for</th>
                          <th scope="col">When</th>
                          <th scope="col">How long</th>
                        </tr>
                      </thead>
                      <tbody>
                        {COOKIES.map(([name, ...rest]) => (
                          <tr key={name} className="max-sm:block max-sm:border-b max-sm:py-3 max-sm:[&>td]:block max-sm:[&>td]:border-0 max-sm:[&>td]:py-0.5">
                            <td className="whitespace-nowrap">
                              <strong>{name}</strong>
                            </td>
                            {rest.map((text) => (
                              <td key={text}>{text}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p>
                      What is recorded with them is on the <a href="/privacy#with-yes">privacy page</a>.
                    </p>
                  </>
                ),
              },
              {
                id: "signals",
                title: "Do Not Track and Global Privacy Control",
                body: <p>If your browser sends one of them, the site takes it as “Essential only” and does not ask. If you then switch recording on yourself, that counts.</p>,
              },
            ]
          : []),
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
