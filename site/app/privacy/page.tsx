import { CookieChoice } from "@/components/cookie-choice";
import { Doc, type Section } from "@/components/pages/doc";
import { facts } from "@/lib/facts";
import { counts } from "@/lib/track";
import { pageMetadata } from "@/lib/page-metadata";
import { creator, site } from "@/lib/site";

export const metadata = pageMetadata("/privacy", "Privacy", "What the BloodTray app and this website know about you, what is counted, who handles it, how long it is kept and how to say no.");

const Mail = () => <a href={`mailto:${creator.email}`}>{creator.email}</a>;

const COUNTED: Section[] = [
  {
    id: "without-yes",
    title: "The website, without your OK",
    body: (
      <>
        <p>
          Until you choose, or if you choose “Essential only”, the site keeps an anonymous count of pages opened, buttons
          pressed and downloads. An entry holds the name of what happened, the page, the time and, on the
          first page of a visit, the label of the link that brought you, such as “linkedin”. There is no IP address, no
          device and no number in it, so it cannot be tied to you. For a download, the country is kept too.
        </p>
        <p>A browser that sends Do Not Track or Global Privacy Control counts as “Essential only”, and is not asked.</p>
      </>
    ),
  },
  {
    id: "with-yes",
    title: "The website, with your OK",
    body: (
      <>
        <p>If you choose “Accept all”, your browser gets a random visitor number and a session number, and the site records:</p>
        <ul>
          <li>your IP address, and the country that belongs to it;</li>
          <li>your browser and its version, your system, and the kind of device;</li>
          <li>your languages, time zone, screen and window size, and whether you like dark colours and less motion;</li>
          <li>the number of processor cores, the memory and the kind of connection, where the browser says so;</li>
          <li>the page you came from, and the campaign labels (“utm_…”) of the link you followed;</li>
          <li>the pages you open, for how long and how far you read, which buttons and outside links you press, and downloads.</li>
        </ul>
        <p>
          It shows me who finds BloodTray, and what on the page works. It is not combined with data from elsewhere and not
          used for ads. You can take your OK back at any time:
        </p>
        <CookieChoice />
      </>
    ),
  },
];
const NOT_COUNTED: Section[] = [
  { id: "counting", title: "The website", body: <p>It does not count or record its visits at the moment.</p> },
];

export default function Privacy() {
  return (
    <Doc
      title="Privacy"
      updated="31 December 2026"
      intro={<p>{counts ? "The app works on your PC and reports nothing. The website counts its visits, and records yours only if you say yes." : "The app works on your PC and reports nothing, and the website does not record visits."}</p>}
      sections={[
        {
          id: "who",
          title: "Who is responsible",
          body: (
            <p>
              BloodTray and this website ({site.url}) are made and run by {creator.name}, an individual developer in India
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
                <li>Your files are worked on where they are. None is uploaded, except one that you send with File Link.</li>
                <li>There is no account, no advertising, and no reporting of what you do or of crashes.</li>
                <li>
                  The screen is only read by a tool that you start: a recording, clips, a screenshot, the OCR, the translator or
                  the second screen. Pictures of it never leave your PC, except to the phone that you have allowed.
                </li>
                <li>
                  The microphone is only open during a recording or clips that you have set to use it, while you listen to yourself,
                  while the voice changer is on, and while the page “Record Voice” is in sight.
                </li>
                <li>
                  Settings are in <strong>%APPDATA%\BloodTray</strong> and results in <strong>Downloads\BloodTray</strong>, or
                  in the folder you choose. Delete both and nothing of BloodTray is left. If you had Traylit, results may still be in <strong>Downloads\Traylit</strong>.
                </li>
              </ul>
              <h3>When the app goes online</h3>
              <p>Only when you use one of these tools. Whoever is on the other side sees your IP address, as with any visit.</p>
              <ul>
                <li><strong>Video downloads:</strong> the address you enter goes straight to that platform. No cookies and no sign-ins of your browsers are read.</li>
                <li><strong>Live Translator:</strong> the text you translate goes to Google Translate, and only after you have switched that on. While it runs live, each changed text is sent by itself. Names and times at the start of chat lines stay on your PC.</li>
                <li><strong>File Link:</strong> the file you choose goes through ppng.io, a public service, when you press the button. The service sees the file and its name, and so does whoever opens the link first.</li>
                <li><strong>Internet speed:</strong> connects to servers of Cloudflare, OVH and Hetzner and moves up to 200 MB of meaningless data.</li>
                <li>
                  <strong>Helper programs</strong> are fetched once, when you press the button that says so: yt-dlp and WinDivert
                  from GitHub, Node.js from nodejs.org, and the models of Voice Split ({facts.voiceModelMb} MB) from GitHub.
                </li>
                <li><strong>Phone tools</strong> stay in your own network. A page is open there only while the tool runs, and only for the phone that you allow. The connection is encrypted.</li>
              </ul>
              <p>Tools that you install for it, such as ffmpeg and LibreOffice, have their own terms.</p>
            </>
          ),
        },
        ...(counts ? COUNTED : NOT_COUNTED),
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
                    <strong>Supabase</strong> stores the counts, the recorded visits and the app&apos;s download, on servers in
                    London, United Kingdom. It gets your IP address with each request and may keep it for a short time in
                    its logs.
                  </li>
                )}
                <li>
                  <strong>GitHub</strong> delivers the source code, a second copy of the download and the voice models, under its own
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
              {counts && <li>IP addresses and full browser names: 90 days, then they are deleted from the records.</li>}
              {counts && <li>Everything else about visits, sessions and visitors: 13 months, so that a month can be compared with the same one a year before.</li>}
              <li>Emails you send me: as long as it takes to deal with them, or as long as the law asks.</li>
            </ul>
          ),
        },
        {
          id: "grounds",
          title: "Why this is allowed",
          body: (
            <p>
              Under the GDPR, the UK GDPR and India&apos;s Digital Personal Data Protection Act, 2023: recording your visits
              rests on your consent, which you can take back as easily as you gave it. Delivering the site, keeping it safe
              and counting without identifiers rest on legitimate interest. Emails are handled because you asked for an
              answer.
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
                {counts && "For your recorded visits, send the value of the cookie “tl_vid” with it: it is the only thing by which I can find them. The anonymous count holds nothing that could be found."}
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
