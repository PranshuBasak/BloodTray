# Traylit launch website

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, in the main session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One launch page at `https://traylit.pranshubasak.site` that shows what Traylit does, uses all nine requested effects, and gives Windows users a working download.

**Architecture:** A static Next.js page in `site/`, inside this repository, so its tool list and pictures come from the app itself. Every section is readable HTML first. GSAP adds the scroll motion, and shaders load only when their section comes near. Only one canvas runs at a time.

**Tech Stack:** Next.js 16.5, React 19.3, TypeScript, Tailwind CSS 4, shadcn, GSAP 3.15 with ScrollTrigger, vgpu 0.7.1 (WebGPU), three 0.188 (WebGL), Vitest, Playwright.

**Spec:** the request of 26 Dec 2026 (nine effects, ten sites, Next.js, shadcn, GSAP, vgpu, Vercel, the domain) and the design in the first half of this document.

---

# The design

## To decide in the review

1. **The download.** Traylit has no public home yet. I suggest a public GitHub repository, `PranshuBasak/Traylit`, with the zip as a release marked "Preview 0.1". That makes the source code and its history public. The other way keeps the code private and puts only the zip on Vercel Blob. Nothing is published before you say yes in Task 11.
2. **Three effects are paid on the sites you listed.** Image Trail and the image ripple are Pro on Bencho, and Image Trail is Pro on Arc too. I write my own instead. If you own a licence, tell me and I use theirs.
3. **Photos.** Three sections need about eight photos. I propose public-domain ones and show you the list, with sources and sizes, before I download any. Your own photos would be better.
4. **English only at launch.** The app also speaks Czech; the page can follow later.
5. **One DNS record.** Your domain is on Cloudflare, so you add one CNAME there. I give you the exact line.

## The story

Traylit's mark is four arrows pointing outwards, and the app lives as a small light beside the clock. The page tells that in one move: **a small light in the corner opens into a whole workshop.** It starts nearly black with one green light at the bottom right, and the light grows until it floods the page.

The navigation is a Windows-style taskbar fixed to the bottom of the page: the mark, five section links, Download, and a clock with the visitor's own time. It is where Traylit really lives, and it stays in reach on a phone.

| # | Section | What the visitor sees | Effect |
|---|---|---|---|
| 1 | **Hero** | Dark page. Green light rises like ink from the tray icon and follows the pointer. | **Fluid Simulation** |
| 2 | **It opens** | The mark turns in 3D while you scroll. Its four arrows push apart, and the app's window opens between them. | **Scroll-Driven 3D** |
| 3 | **Six kinds of work** | Real screens of the app as covers you flick through: video, images, audio, utilities, text, time. | **3D Carousel** |
| 4 | **Take the background away** | A photo opens from the outline of its subject, and the background leaves. Traylit made the cut-out. Beside it, a slider compares a JPEG before and after. | **Image Mask Reveal** |
| 5 | **Drop one format, get another** | Press a picture and a wave runs through it, while its name rewrites itself from `photo.heic` to `photo.jpg`. | **Ripple Distortion** and **Text Scramble** |
| 6 | **It stays on your PC** | A picture made of dots. The dots lean away from the pointer and never leave the frame. | **Halftone Effect** |
| 7 | **Small on purpose** | The light floods the page green. Four measured numbers and one chart of 60 working tools out of 103. | none, a quiet moment |
| 8 | **Every tool** | A list of all 60. Pointing at a row brings up that tool's screen beside the pointer. | **Row Hover Preview** |
| 9 | **Download** | Results made with Traylit scatter behind the pointer around one button. Below: what it needs, questions, credits. | **Image Trail** |

## The words

- H1: **Sixty small tools, one click from the clock.**
- Below it: "Traylit sits in the Windows tray and does the small jobs: convert a photo, cut a clip, tidy a text. It works on your PC and needs no account."
- Buttons: **Download for Windows** and **See all 60 tools**.
- Section 2, one line at a time: "Click the light." / "The window is there in 0.3 seconds." / "Everything is on one page."
- Section 6: "Your files stay on your PC. The one download is the voice model for Voice Split, 49 MB, the first time you use it."
- Section 7: 0.3 s to open, under 0.2 % of one core when idle, 86 to 97 MB of memory, 5.5 MB program. Under them: "Measured on one Windows 11 PC, December 2026."
- Beside the download: "Preview. 60 of 103 planned tools work today. Windows may warn you, because the app is not signed yet. Video and audio tools need ffmpeg."
- Why it exists, between sections 7 and 8, in the maker's own voice (asked for on 26 Dec): "Blood is a brand-new language, and it was making waves. I wanted to know how it holds up in a real app, so I rebuilt one I like in it and measured the result."
- Credits, on the page, in the README and at the top of the GitHub release (asked for on 26 Dec): "Inspired by and rewritten from [QUANT](https://github.com/noqter/QUANT) by [noqter](https://github.com/noqter) and its contributors. MIT licence."

No invented reviews, user counts or company logos.

## The look

Dark, taken from the app, with one accent. The six group colours appear only on tool icons, as in the app.

| Token | Value | Use |
|---|---|---|
| `--background` | `#0B0B0E` | page |
| `--card` | `#131316` | panels, taskbar |
| `--input` | `#19191D` | fields |
| `--border` | `#28282E` | lines |
| `--foreground` | `#F7F7FA` | text |
| `--muted-foreground` | `#B6B6BF` | second text |
| `--primary` | `#60E5A0` | the light: buttons, focus, section 7 |
| `--primary-foreground` | `#0B0B0E` | text on green |
| `--group-video`, `-photo`, `-audio`, `-utils`, `-text`, `-time` | `#85BCFF`, `#DAA2F1`, `#F0B977`, `#60E5A0`, `#BCB2FF`, `#72D8E0` | tool icons |

- **Type:** Schibsted Grotesk for everything, headlines at 600 with tight tracking. Martian Mono only for file names and sizes, where equal widths also keep the scramble from jumping.
- **Shape:** radius 8 for controls and 13 for cards, as in the app. Lines instead of shadows.
- **Motion:** entrances take 0.9 s with `power3.out`, small reactions 0.25 s. Scroll scenes follow the scroll with a 0.6 s lag. The page keeps the browser's own scrolling.

## Where each piece comes from

| Piece | Source | Terms |
|---|---|---|
| Fluid | **vgpu** `example:fluid`, recoloured, with its light source at the tray icon | MIT |
| Halftone, ripple | own shaders, run by **vgpu**; its registry has neither | own |
| Scroll 3D | own scene in three.js, driven by GSAP | own |
| 3D Carousel | **affectUI** `cover-flow` | MIT, free item |
| Text Scramble | **beUI** `text-scramble` | MIT |
| Before and after slider | **Arc (uiarc)** `image-compare` | MIT, free item |
| Tools chart | **EvilCharts** bar chart | MIT |
| Glow on the download button | **libraries.dev** `border-beam` | MIT |
| Questions | **transitions.dev** accordion | free to use in a site |
| Mask reveal, row preview, image trail | own, with GSAP; recipes from the **motion skill** | own |
| Button, sheet, input, tabs, tooltip | **shadcn** | MIT |

Looked at and left out: **Bencho** (the two effects that fit are Pro), **BoardUI** (dashboards and agent screens), **HorizonX** (subscription; I could not read the terms of its few free pieces) and **Kobra** (has a free halftone, but I could not find its licence).

---

# The build

## Global Constraints

- Everything is in `site/`, except the small app change in Task 1. Work happens on branch `site`.
- Every number and tool name on the page comes from `site/content/`, which a script writes from the app. None is typed into a component.
- Colours, words and sources are the ones in the tables above.
- Text is in the HTML and visible without JavaScript. Motion only ever starts from a visible state.
- With `prefers-reduced-motion: reduce` nothing is pinned, no canvas runs, and every picture shows its final state.
- No WebGPU or WebGL means a still picture in the same place and size.
- Only one canvas runs at a time. It stops off screen and in a hidden tab, and draws at 2x pixel density at most.
- First load: at most 220 KB of compressed JavaScript. three, vgpu and the chart load later. LCP at most 2.5 s and CLS at most 0.05 in Lighthouse's phone profile.
- No analytics, cookies or outside requests from the page.
- Pictures of the app show no user name, folder path or private file.
- Only free components. Their licence texts go into `site/THIRD_PARTY.md`.
- Each task ends with `npm run check` (types, lint, Vitest) and `npm run e2e` passing, then a commit.

## Review Focus

1. **A browser without WebGPU or WebGL:** every section shows its still picture and no error. Task 3.
2. **Reduced motion:** the page is a normal, complete, unpinned page. Task 4.
3. **A phone:** nothing depends on hovering, and nothing is wider than 390 px. Task 8.
4. **JavaScript fails or is off:** all text, the tool list and the download link are there. Task 2.
5. **A visitor on a Mac or a phone:** the page says the app is for Windows and offers to copy the link, instead of handing them a zip. Task 9.

## Files

```
site/
  app/            layout.tsx, page.tsx, globals.css, opengraph-image.tsx, sitemap.ts, robots.ts
  components/
    ui/           shadcn and installed components
    taskbar.tsx   the navigation
    sections/     hero, opening, kinds, cutout, convert, local, numbers, tools, download
    effects/      fluid, ripple-picture, halftone-picture, mask-reveal, row-preview, image-trail
    scene/        opening-scene.ts (three), opening-timeline.ts (pure numbers)
  shaders/        fluid/ (from vgpu), ripple.wgsl, halftone.wgsl
  lib/            tools.ts, facts.ts, release.ts, stage.ts, motion.ts, mark.ts
  content/        tools.json, facts.json, release.json
  public/shots/   one WebP per tool, and the six larger screens
  scripts/        sync-app.mjs, package-release.ps1
  tests/          *.test.ts (Vitest), e2e/*.spec.ts (Playwright)
```

### Task 1: The app supplies its own list and pictures

**Files:** Modify `app/startup.blood`, `app/main.blood`, `app/startup_tests.blood`. Create `site/package.json`, `site/scripts/sync-app.mjs`, `site/tests/sync-app.test.ts`, `site/content/facts.json`.

**Interfaces**
- Produces: `Traylit.exe --headless-render <png> --frames 2 --open <tool id>`
- Produces: `buildTools(catalogue: Entry[], ported: string[], icons: Record<string, string>): Tool[]`, written to `content/tools.json`
- Produces: `type Tool = { id: string; title: string; sub: string; group: Group; icon: string; working: boolean; shot: string | null }` and `type Group = "video" | "photo" | "audio" | "utils" | "text" | "time"`

- [ ] **Step 1:** Write the failing app test: `opened_tool(["Traylit.exe", "--headless-render", "a.png", "--open", "qr"])` is `.Some("qr")`; an unknown id, a missing value, and `--open` without `--headless-render` are all `.None`.
- [ ] **Step 2:** Run the `app` tests. Expected: the new test fails.
- [ ] **Step 3:** Implement `priv fn opened_tool(args: Vec<str>) -> Option<str>` in `app/startup.blood`, and open that tool before the first frame in `main.blood`.
- [ ] **Step 4:** Run the `app` tests. Expected: all pass, 276 or more.
- [ ] **Step 5:** Write the failing site test against the real catalogue files:

```ts
expect(tools).toHaveLength(103);               // the 5 disabled entries are left out
expect(tools.filter(t => t.working)).toHaveLength(60);
expect(countByGroup(working)).toEqual({ video: 18, photo: 14, audio: 10, utils: 9, text: 6, time: 3 });
expect(working.every(t => t.icon && t.title && t.sub)).toBe(true);
```

- [ ] **Step 6:** Implement the script. It reads `assets/en.json`, `assets/icons.json` and `PORTED` from `core/catalog.blood`, renders each working tool four at a time, and saves WebP at 1280 px wide. It stops with a message if a picture is missing.
- [ ] **Step 7:** Run it and look at all 60 pictures on one contact sheet. Expected: each shows its own tool, no "Coming in a later version", no user name or path.
- [ ] **Step 8:** Commit.

### Task 2: The page without effects

**Files:** Create the Next.js project, `app/*`, `components/taskbar.tsx`, all nine files in `components/sections/`, `lib/tools.ts`, `lib/facts.ts`, `lib/mark.ts`, `tests/e2e/page.spec.ts`.

**Interfaces**
- Consumes: `content/tools.json`, `content/facts.json`
- Produces: `working: Tool[]`, `planned: Tool[]`, `byGroup(tools: Tool[]): Record<Group, Tool[]>`, `facts: { openSeconds: number; idleCorePercent: number; memoryMb: [number, number]; programMb: number; formats: number }`
- Produces: `MARK_ARROW: string`, the outline of one arrow as an SVG path in a 100 × 100 box. The mark is that path at 0, 90, 180 and 270 degrees.
- Produces: section ids `top`, `opens`, `kinds`, `cutout`, `convert`, `local`, `numbers`, `tools`, `download`

- [ ] **Step 1:** Create the project with shadcn, the tokens and the two fonts from `next/font`. Set up Vitest, and Playwright with four projects: 1280 px, 390 px touch, reduced motion, and JavaScript off.
- [ ] **Step 2:** Write the failing page tests: exactly one `h1` with the text above; the nine ids in order; with JavaScript off, 60 tool titles, the four numbers and the download link are visible; `document.documentElement.scrollWidth` equals the window width at 390 px; the taskbar's links work with Tab and Enter; no request leaves the site's own address.
- [ ] **Step 3:** Build the sections as finished, static layouts with their final words and still pictures.
- [ ] **Step 4:** Draw the mark as a path over `assets/mark.png`. Expected: at 512 px it covers the original with no visible difference in shape.
- [ ] **Step 5:** Run the checks. Expected: all pass. Look at 1280 px and 390 px screenshots.
- [ ] **Step 6:** Commit.

### Task 3: One running canvas, and the fluid hero

**Files:** Create `lib/stage.ts`, `lib/motion.ts`, `components/effects/fluid.tsx`, `shaders/fluid/*`, `tests/stage.test.ts`, `tests/e2e/hero.spec.ts`. Modify `next.config.ts`, `sections/hero.tsx`.

**Interfaces**
- Produces: `pickActive(stages: { id: string; visible: number }[], hidden: boolean): string | null`, the stage with the largest visible share, at least 0.15; on a tie the first; `null` in a hidden tab
- Produces: `useStage(ref, { id, start, stop })`, which calls `start` and `stop` as that choice changes
- Produces: `canRun(kind: "webgpu" | "webgl"): Promise<boolean>`, false with reduced motion
- Produces: `EASE = "power3.out"`, `ENTER = 0.9`, `REACT = 0.25`, `SCRUB = 0.6`

- [ ] **Step 1:** Write failing tests for every rule of `pickActive`.
- [ ] **Step 2:** Implement `stage.ts`. Expected: tests pass.
- [ ] **Step 3:** Pull `example:fluid` with the vgpu tool. Add `wgslTurbopackRule({ minify: true })` to the Next.js configuration.
- [ ] **Step 4:** Write the failing hero tests: with WebGPU the canvas has green pixels within 2 s; with `navigator.gpu` removed the still picture shows and the console has no error; the heading is visible in the first paint; scrolling to section 3 stops the fluid's frames.
- [ ] **Step 5:** Adapt the fluid: green dye, the source at the tray icon's position, the field sized to the canvas, and no blur or tint behind the words that lowers their contrast below 4.5 to 1.
- [ ] **Step 6:** Run the checks. Expected: all pass. Commit.

### Task 4: The mark opens the window

**Files:** Create `components/scene/opening-timeline.ts`, `components/scene/opening-scene.ts`, `tests/opening.test.ts`, `tests/e2e/opening.spec.ts`. Modify `sections/opening.tsx`.

**Interfaces**
- Consumes: `MARK_ARROW`, `useStage`, `SCRUB`, the picture of the app's home page
- Produces: `openingAt(p: number): { turn: number; spread: number; open: number; camera: number; line: 0 | 1 | 2 }`

- [ ] **Step 1:** Write the failing tests: input is clamped to 0 to 1; at 0 `spread` and `open` are 0; `open` stays 0 until `spread` passes 0.25; at 1 `turn` is a whole turn and `open` is 1, so the window faces the visitor squarely; `line` goes 0, 1, 2 and never back as `p` grows.
- [ ] **Step 2:** Implement `openingAt`. Expected: tests pass.
- [ ] **Step 3:** Build the scene: four arrows cut from `MARK_ARROW` with bevelled edges, and the window as a rounded plane with the real screen, clipped to the space between the arrows. One key light, one soft environment, no downloaded model.
- [ ] **Step 4:** Pin the section for 2.5 screens and drive the scene from GSAP.
- [ ] **Step 5:** Write the end-to-end tests: at the end the window is fully inside the view at 1280 and 390 px; resizing in the middle keeps the scene centred; going back to the page restores the right state; with reduced motion the section is not pinned, and shows the open window and all three lines.
- [ ] **Step 6:** Run the checks, look at the scene at 0, 25, 50, 75 and 100 %. Commit.

### Task 5: Six kinds of work

**Files:** Create `components/ui/cover-flow.tsx` (installed), `public/shots/kind-*.webp`, `tests/e2e/kinds.spec.ts`. Modify `sections/kinds.tsx`.

**Interfaces**
- Consumes: `byGroup(working)`, the group colours
- Produces: six covers in the order video, photo, audio, utils, text, time

- [ ] **Step 1:** Take six screens of the real app with a file loaded and a result shown, using demo files with neutral names. This needs your OK for screen control again.
- [ ] **Step 2:** Write the failing tests: six covers; arrow keys and a swipe change the cover; the caption gives the group's name and its number of tools (18, 14, 10, 9, 6, 3).
- [ ] **Step 3:** Install and theme the component. Sound stays off.
- [ ] **Step 4:** Run the checks, commit.

### Task 6: Pictures that change

**Files:** Create `components/effects/mask-reveal.tsx`, `components/effects/ripple-picture.tsx`, `shaders/ripple.wgsl`, `components/ui/image-compare.tsx`, `components/ui/text-scramble.tsx` (installed), `lib/ripple.ts`, `tests/ripple.test.ts`, `tests/e2e/pictures.spec.ts`. Modify `sections/cutout.tsx`, `sections/convert.tsx`.

**Interfaces**
- Consumes: `useStage`, `canRun`, `SCRUB`
- Produces: `<MaskReveal photo cutout mask alt />` and `<RipplePicture src alt onPress />`
- Produces: `addRipple(list: Ripple[], r: Ripple, now: number): Ripple[]`, which drops ripples older than 2.4 s and keeps the newest 6

- [ ] **Step 1:** Make the material with Traylit itself: one cut-out, one JPEG at a smaller size, one converted photo. Write the real byte sizes to `content/facts.json`.
- [ ] **Step 2:** Write the failing tests: the rules of `addRipple`; halfway through the scroll the subject shows and the background is partly gone; the comparison slider moves with the arrow keys; a press on the picture, or Enter on it, changes the file name; five quick presses end on the last name.
- [ ] **Step 3:** Build the reveal with a CSS mask moved by GSAP, and the ripple as a shader that shifts the picture along each ring and fades it out.
- [ ] **Step 4:** Run the checks, commit.

### Task 7: It stays here, and it is small

**Files:** Create `components/effects/halftone-picture.tsx`, `shaders/halftone.wgsl`, `components/ui/bar-chart.tsx` (installed), `tests/e2e/local-numbers.spec.ts`. Modify `sections/local.tsx`, `sections/numbers.tsx`.

**Interfaces**
- Consumes: `useStage`, `facts`, `working`, `planned`
- Produces: `<HalftonePicture src alt cell={9} />`

- [ ] **Step 1:** Write the failing tests: no dot is drawn outside the frame, checked on the canvas's outer pixels; the numbers equal `facts.json`; the chart also exists as a table for screen readers, and its rows add up to 60 and 103; text on green has a contrast of at least 4.5 to 1.
- [ ] **Step 2:** Read the `dataviz` skill, then build both sections. The green flood is one colour change tied to the scroll. The numbers do not count up.
- [ ] **Step 3:** Run the checks, commit.

### Task 8: Every tool, with a preview

**Files:** Create `components/effects/row-preview.tsx`, `tests/tools.test.ts`, `tests/e2e/tools.spec.ts`. Modify `lib/tools.ts`, `sections/tools.tsx`.

**Interfaces**
- Consumes: `working`, `planned`, `shot`
- Produces: `findTools(tools: Tool[], query: string, group: Group | "all"): Tool[]`, where every word must appear in the title or subtitle, ignoring case

- [ ] **Step 1:** Write the failing tests: "jpeg" finds the JPEG tool; spaces alone find all 60; "zzz" shows "No tool with that name yet."; the preview follows the pointer and stays inside the window at every edge; moving quickly over 20 rows ends on the right picture; keyboard focus on a row shows its preview; on touch a tap opens the picture under the row, and a second tap closes it; a switch adds the 43 planned tools, marked "Soon", without previews.
- [ ] **Step 2:** Implement. Only the pictures near the pointer load early.
- [ ] **Step 3:** Run the checks at 390 px too, commit.

### Task 9: Download

**Files:** Create `lib/release.ts`, `content/release.json`, `components/effects/image-trail.tsx`, `components/ui/accordion.tsx`, `scripts/package-release.ps1`, `THIRD_PARTY.md`, `tests/release.test.ts`, `tests/e2e/download.spec.ts`. Modify `sections/download.tsx`.

**Interfaces**
- Produces: `type Release = { version: string; url: string; bytes: number; sha256: string }`
- Produces: `downloadState(release: Release | null, userAgent: string): "ready" | "not-windows" | "soon"`
- Produces: `package-release.ps1`, which makes `out\release\Traylit-0.1.0-preview-x64.zip` and prints its size and SHA-256

- [ ] **Step 1:** Write the failing tests for `downloadState`: Windows with a release is `ready`; a Mac, an iPhone and Android are `not-windows`; no release is `soon`; an empty user agent with a release is `ready`. On the page, `not-windows` shows "Traylit is for Windows 10 and 11" and a button that copies the link.
- [ ] **Step 2:** Build the section. The trail uses at most 12 pictures in the page at once, and none on touch or with reduced motion. The questions are: Is it free? Does it go online? Why does Windows warn me? What needs ffmpeg? Which tools are missing? What is Blood?
- [ ] **Step 3:** Write the packaging script. The zip holds `Traylit.exe`, `assets\`, `models\`, `LICENSE` and the notices, and nothing else. Settle the open licence question of the background model first; if it may not be passed on, stop and ask.
- [ ] **Step 4:** Unpack the zip into an empty folder and start it from there. Expected: the window opens, and Remove background works.
- [ ] **Step 5:** Run the checks, commit.

### Task 10: The whole page

**Files:** Create `app/opengraph-image.tsx`, `tests/e2e/whole.spec.ts`. Modify what the checks find.

- [ ] **Step 1:** Add the title, description, share picture, icon, sitemap and structured data for a Windows application, with no rating.
- [ ] **Step 2:** Run Lighthouse in the phone profile three times and take the middle result. Expected: performance at least 90, accessibility 100, and the limits from Global Constraints.
- [ ] **Step 3:** Record a slow scroll through the page at 1280 px. Expected: at least 55 frames a second on this PC, and never two canvases running.
- [ ] **Step 4:** Go through it by hand at 1280 and 390 px, by keyboard only, and with reduced motion.
- [ ] **Step 5:** Have a fresh reviewer check the whole branch, with the Review Focus list. Fix what matters, each with a test first. Commit.

### Task 11: Online

Every step here is public, so each waits for your OK.

- [ ] **Step 1:** Search the repository and its history for secrets, private names and paths, and show you what would become public. Then create the GitHub repository and push.
- [ ] **Step 2:** Write the release notes: the credit to noqter and QUANT first, then why Traylit exists (to try and benchmark Blood), what works, what is missing, and what it needs. Show them to you. Publish the zip as release `v0.1.0-preview`. Put its address, size and SHA-256 in `content/release.json`. Download it again. Expected: the same SHA-256.
- [ ] **Step 3:** Create the Vercel project `traylit` in your team, with `site` as its root folder. Check the preview address with the end-to-end tests.
- [ ] **Step 4:** Add `traylit.pranshubasak.site` to the project. You add the CNAME `traylit` in Cloudflare with the value Vercel shows, set to "DNS only".
- [ ] **Step 5:** Check the live address: the certificate is valid, all nine sections work, and the download arrives and starts.

## Left for later

Czech, a changelog page, a signed app and an installer (both in the app's plan 7), and visitor statistics.
