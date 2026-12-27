# Traylit admin page: design

Agreed with Pranshu on 27 December 2026 ("Yes, with labels").

## Why

To see whether the launch works and which post brings people. Today the numbers are six reports in the Supabase dashboard, days run from midnight UTC, and 23 of the first 28 page views came from people who had not accepted cookies, so nothing says how they arrived.

## Goals

- One private page, `/admin`, with visits, download clicks, sources, pages, countries, devices and versions.
- Only Pranshu can sign in and read it.
- The label of the link that brought a visit is kept for everyone, with or without a yes to cookies.
- Days are those of India (`Asia/Kolkata`).
- Pranshu's own visits are not counted in a browser where they are signed in.

## Not in it

- No lists of single visitors, and no IP addresses.
- No publishing, editing or deleting from the page.
- No finished downloads and no GitHub downloads: only clicks on the site's download buttons.
- No secret key and no server function on Vercel.

## Approaches

| | Trade-off |
|---|---|
| **A page that asks Supabase itself (chosen)** | Fits a site made of plain files. The database decides who may read. Adds one package, on `/admin` only. |
| A page built by a Vercel function | Needs the secret key on Vercel, server code and a session of its own. |
| An analytics service | Least to build, but another company gets the visits, against the privacy page. |

Sign-in is by a link in an email. A password could leak or be guessed, and GitHub sign-in needs a secret to look after. Supabase's own mailer sends 2 emails an hour, and only to members of the Supabase team, which is enough for one person.

## How it behaves

- **Signed out:** one field for the email and a button. The answer is always "If that address may sign in, a link is on its way.", so the page does not tell who the admin is.
- **Signed in:** 7 days, 30 days or all. Four numbers, each beside the same stretch of time before: page views, download clicks, clicks per 100 views, people who accepted cookies. Two charts by day. Then the lists, at most ten rows each.
- **An account that is not the admin** is told that it cannot see the numbers.
- **A used or old link, no connection, too many emails:** each says what happened and what to do.
- `/admin` is linked nowhere, has `noindex`, shows no footer, taskbar or cookie question, and is never counted.

## Changed on 27 December 2026, after the first look

Pranshu asked for an email and a password instead of the emailed link. The same day the link came back beside them, with a way to set a new password by email. What is said about the link above holds for both emails. There is no sign-up: the one user is made in the Supabase dashboard.

## Who may read

`private.admins` holds the user's id, in a schema that the API does not serve. `public.admin_report(days)` checks it and returns totals only. The public key cannot call it. Sign-ups are switched off.

## The label

The first page of a visit sends `utm_source`, or else `ref`, which Product Hunt adds to its links. It is kept as one lower-case word of at most 40 letters, digits, dots, dashes or underscores; anything else, such as an email address, is dropped. No number, address or device goes with it. The privacy page says so. Visits from before the change stay without a label.

## Left to the builder

The look of the cards, charts and lists, within the site's own colours and type.
