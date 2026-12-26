import { OptOut } from "@/components/opt-out";
import { Doc, type Section } from "@/components/pages/doc";
import { facts } from "@/lib/facts";
import { counts } from "@/lib/metrics";
import { pageMetadata } from "@/lib/page-metadata";
import { creator, site } from "@/lib/site";

export const metadata = pageMetadata("/privacy", "Privacy", "What the Traylit app and this website know about you, what is counted, who handles it, how long it is kept and how to say no.");

const Mail = () => <a href={`mailto:${creator.email}`}>{creator.email}</a>;

const counting: Section = counts
  ? {
      id: "counting",
      title: "What this website counts",
      body: (
        <>
          <p>To learn how people find Traylit and whether the page works for them, the site counts visits. For a page you open it keeps:</p>
          <ul>
            <li>the page, and the name of the site you came from, without the rest of its address, or the label (“utm_source”) of the link you followed;</li>
            <li>the kind of browser, system and device, such as “Firefox, Windows, computer”, without versions;</li>
            <li>your language, your time zone and the width of the window to the nearest hundred;</li>
            <li>how long the page was open, how far you scrolled, the last part of the front page you reached, and whether you pressed Download or Copy the link.</li>
          </ul>
          <p>
            There is no identifier, so two visits by one person look like visits by two. No cookie is set, no IP address
            is saved with a visit, and nothing is combined with data from elsewhere or used for ads.
          </p>
          <p>
            A browser that sends Do Not Track or Global Privacy Control is not counted at all. Nor is yours, if you say so
            here. The switch leaves one note in this browser, so that the choice is remembered:
          </p>
          <OptOut />
        </>
      ),
    }
  : { id: "counting", title: "What this website counts", body: <p>Nothing. This website does not count its visits at the moment.</p> };

export default function Privacy() {
  return (
    <Doc
      title="Privacy"
      updated={site.updated}
      intro={<p>The app works on your PC and reports nothing. The website counts visits without knowing whose they are. That is all of it, and the details are below.</p>}
      sections={[
        {
          id: "who",
          title: "Who is responsible",
          body: (
            <p>
              Traylit and this website ({site.url}) are made and run by {creator.name}, an individual developer in India
              (“I”). For the law I am the controller of the data described here. Write to <Mail />.
            </p>
          ),
        },
        {
          id: "app",
          title: "The app",
          body: (
            <>
              <ul>
                <li>Your files are worked on where they are. None is uploaded.</li>
                <li>There is no account, no advertising, and no reporting of what you do or of crashes.</li>
                <li>
                  The app goes online for one thing: when you first use Voice Split, it downloads its voice models (
                  {facts.voiceModelMb} MB) from GitHub. GitHub then sees your IP address, as for any download.
                </li>
                <li>
                  Settings are in <strong>%APPDATA%\Traylit</strong> and results in <strong>Downloads\Traylit</strong>, or
                  in the folder you choose. Delete both and nothing of Traylit is left.
                </li>
              </ul>
              <p>Tools that you install for it, such as ffmpeg and LibreOffice, have their own terms.</p>
            </>
          ),
        },
        counting,
        {
          id: "others",
          title: "Who else is involved",
          body: (
            <>
              <ul>
                <li>
                  <strong>Vercel</strong> delivers this website. It gets your IP address with each request, as every web
                  server does, and may keep it for a short time in its logs.
                </li>
                {counts && (
                  <li>
                    <strong>Supabase</strong> stores the counted visits. It too gets your IP address with the request and
                    may keep it for a short time in its logs. It is not stored with the visit.
                  </li>
                )}
                <li>
                  <strong>GitHub</strong> delivers the download, the source code and the voice models, under its own
                  privacy statement.
                </li>
              </ul>
              <p>
                These companies may handle data outside your country, for example in the United States. I sell and rent no
                data. I would hand data over only if the law required it. Fonts, pictures and scripts come from this site
                itself, so no other company learns that you were here.
              </p>
            </>
          ),
        },
        {
          id: "how-long",
          title: "How long it is kept",
          body: (
            <ul>
              {counts && <li>Counted visits: 13 months, so that a month can be compared with the same one a year before. Then they are deleted.</li>}
              <li>Emails you send me: as long as it takes to deal with them, or as long as the law asks.</li>
            </ul>
          ),
        },
        {
          id: "grounds",
          title: "Why this is allowed",
          body: (
            <p>
              Under the GDPR and the UK GDPR, the ground is legitimate interest: to deliver the site, to keep it safe, and
              to know in general terms how it is used, in the way that says least about you. Emails are handled because you
              asked for an answer. India&apos;s Digital Personal Data Protection Act, 2023, is followed in the same way.
            </p>
          ),
        },
        {
          id: "rights",
          title: "Your rights",
          body: (
            <>
              <p>
                You can ask what I hold about you, have it corrected or deleted, get a copy, or object. Write to <Mail />.
                Counted visits carry nothing by which yours could be found, so I can stop counting you, but cannot pick out
                what was counted.
              </p>
              <p>If you are not satisfied, you can complain to the data protection authority where you live.</p>
            </>
          ),
        },
        {
          id: "children",
          title: "Children",
          body: <p>Neither the app nor the site is aimed at children, and neither asks anyone for their name or age.</p>,
        },
        {
          id: "changes",
          title: "Changes",
          body: (
            <p>
              When this page changes, so does the date at its top. Every earlier version can be read in{" "}
              <a href={site.source}>the public source code</a>.
            </p>
          ),
        },
      ]}
    />
  );
}
