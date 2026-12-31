# What this site is made with

## Code copied into the site

| Part | From | Licence |
|---|---|---|
| `shaders/fluid/` | [vgpu](https://vgpu.sh), example `fluid` | MIT, © 2025 Vercel, Inc. (`shaders/fluid/LICENSE`) |
| `components/ui/cover-flow.tsx` | [affectUI](https://www.affectui.com/components/cover-flow), free item | MIT, © affectUI |
| `components/ui/image-compare.tsx` | [Bencho](https://bencho.dev/blocks/image-compare), free block | MIT, © 2026 Lorenzo Cabra |
| `components/ui/text-scramble.tsx` | [beUI](https://beui.dev), `text-scramble` | MIT, © starc007 (beUI) |
| the questions' motion in `app/globals.css` | [transitions.dev](https://transitions.dev/transitions/accordion/) | free to use in a site, © 2026 Jakub Antalik |
| `public/quant/` | [QUANT](https://github.com/noqter/QUANT) 1.27.0: pictures of its pages, cut and made smaller by `scripts/sync-quant.mjs` | MIT, © noqter and QUANT contributors |
| `lib/learn/blood.tmLanguage.json` | [Blood](https://github.com/anomalyco/blood) 0.0.28, its grammar for editors | MIT, © the Blood authors |
| `components/ui/` button, input, switch, tooltip | [shadcn/ui](https://ui.shadcn.com) | MIT, © 2023 shadcn |

Each of these files says what was changed. The packages in `package.json` keep their own licences:
`border-beam`, `three`, `vgpu`, `next` and `@supabase/auth-js` are MIT, GSAP has its
[standard no-charge licence](https://gsap.com/standard-license).

MIT licence text, for the parts above that carry it:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
> associated documentation files (the "Software"), to deal in the Software without restriction, including
> without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
> following conditions: The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
> KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
> PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR
> ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Fonts

[Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) and
[Martian Mono](https://github.com/evilmartians/mono), both under the
[SIL Open Font License 1.1](https://openfontlicense.org), served from the site itself.

## Demo files

`scripts/demo/coast.mp4` is a slow pan over the photo of La Marina, and `scripts/demo/interview.mp3` a
plain tone. Both were made for this site with ffmpeg.

## Photos

All are CC0, from Wikimedia Commons, and need no credit. With thanks to:

| Photo | By |
|---|---|
| [Kingfisher](https://commons.wikimedia.org/wiki/File:Eisvogel_kingfisher.jpg) | Frank-2.0 |
| [Lighthouse at night](https://commons.wikimedia.org/wiki/File:Lighthouse_at_night_(Unsplash).jpg) | Janus Y |
| [La Marina lighthouse](https://commons.wikimedia.org/wiki/File:La_Marina_Lighthouse_cliffside_(Unsplash).jpg) | Dan Gold |
| [Clouds in a mountain lake](https://commons.wikimedia.org/wiki/File:Clouds_mirrored_in_a_mountain_lake_(Unsplash).jpg) | Ales Krivec |
| [Lighthouse under the Milky Way](https://commons.wikimedia.org/wiki/File:LIGHTHOUSE_between_Milkyway_(Unsplash).jpg) | Robert Wiedemann |
| [Whiteford lighthouse](https://commons.wikimedia.org/wiki/File:The_Whiteford_Lighthouse_(Unsplash).jpg) | Alfonso Ninguno |
| [Red fox](https://commons.wikimedia.org/wiki/File:Red_fox_(2230731).jpg) | a Pixabay user |
| [Park in Quebec City](https://commons.wikimedia.org/wiki/File:Snow-covered_park_at_night_in_Quebec_City.jpg) | Wilfredo Rodríguez |

BloodTray itself cut out the kingfisher, compressed the lighthouse, made the fox gray and the Whiteford
lighthouse coarse.
