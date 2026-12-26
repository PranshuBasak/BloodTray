// The launch film as one timeline on a grid of 120 beats a minute. window.seek(seconds) shows a moment of it.
const ARROW = "M50 3.8L68.9 22.6L62.4 29.4L55.1 22.4V44.9L50 50L44.9 44.9V22.4L37.6 29.4L31.1 22.6Z";
const mark = () => `<svg class="mark" viewBox="0 0 100 100" width="100%" height="100%">${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 50 50)"><path class="arrow" d="${ARROW}"/></g>`).join("")}</svg>`;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
$("#tray").innerHTML = mark();
$("#endmark").innerHTML = mark();
const shot = (id) => `../site/public/shots/${id}.webp`;

const KINDS = [
  { name: "Video", count: 13, tools: ["gif", "compress", "vcrop"] },
  { name: "Audio", count: 10, tools: ["denoise", "normalize", "voicesplit"] },
  { name: "Text", count: 6, tools: ["json", "case", "count"] },
  { name: "And the rest", count: 13, tools: ["qr", "mega", "password"] },
];
$("#kinds").innerHTML = KINDS.map(
  ({ name, count, tools }, i) => `<div class="abs kind" data-i="${i}" style="inset:0">
    <div class="glow" style="width:1900px;height:1500px;left:480px;top:-200px;background:radial-gradient(closest-side,${["#7ab8ff55", "#ffb45e4d", "#60e5a052", "#d79bff4d"][i]},transparent)"></div>
    <div class="abs" style="left:110px;top:372px"><div class="big" style="font-size:${name.length > 6 ? 128 : 190}px"><div class="line"><span>${name.replace("And the rest", "And the<br>rest")}</span></div></div>
    <div class="small" style="margin-top:26px;font-size:50px"><div class="line"><span><b class="kind-count">${count}</b> tools</span></div></div></div>
    ${tools.map((t, k) => `<img class="shot" src="${shot(t)}" style="width:${[900, 760, 760][k]}px;left:${[830, 1130, 690][k]}px;top:${[238, 40, 520][k]}px;z-index:${[3, 2, 1][k]}">`).join("")}
  </div>`,
).join("");
const WALL = "crop cutout convert resize effects blur pixel sharpen avatar border jpeg draw rotate palette shades gradient contrast finder imageinfo frame gif mute compress speed fps vsize turn vcrop repeat mp4 fit reframe volume extract normalize denoise mono tempo bass fade silence voicesplit mega qr password uuid color epoch units percent paper symbols count case lines json b64 urlencode watch countdown".split(" ");
$("#wall").innerHTML = WALL.map((id) => `<img src="${shot(id)}">`).join("");
$("#nums").innerHTML = [["0.3 s", "from the click to the window"], ["&lt; 0.2 %", "of one processor core while it waits"], ["86–97 MB", "of memory"], ["5.5 MB", "for the whole program"]]
  .map(([n, t]) => `<div class="cell" style="border-top:3px solid #0b0b0e;padding-top:18px"><div class="num" style="font-size:176px"><div class="line"><span>${n}</span></div></div><div style="font-size:38px;margin-top:8px"><div class="line"><span>${t}</span></div></div></div>`)
  .join("");

// The first picture is what stands still before anyone presses play, so it is a whole one.
gsap.set("#cursor", { autoAlpha: 0 });
gsap.set("#ask", { visibility: "visible" });
const tl = gsap.timeline({ paused: true, defaults: { ease: "expo.out", duration: 0.9 } });
const show = (id, from, to) => tl.set(id, { visibility: "visible" }, from).set(id, { visibility: "hidden" }, to);
const rise = (what, at, gap = 0.09) => tl.fromTo(what, { yPercent: 115 }, { yPercent: 0, stagger: gap }, at);
const sink = (what, at) => tl.to(what, { yPercent: -115, duration: 0.45, ease: "power3.in", stagger: 0.04 }, at);
const words = (id) => $$(`${id} .line > span`);

// 0 to 4: small jobs
show("#ask", 0, 4);
$$(".job").forEach((e, i) => {
  gsap.set(e, { autoAlpha: i === 0 ? 1 : 0 });
  if (i === 0) return void tl.set(e, { autoAlpha: 0 }, 0.85);
  tl.fromTo(e, { autoAlpha: 1, x: 70 }, { x: 0, duration: 0.7, immediateRender: false }, 0.1 + i * 0.75).set(e, { autoAlpha: 0 }, 0.1 + (i + 1) * 0.75);
});
tl.fromTo("#askglow", { opacity: 0, x: -200 }, { opacity: 0.55, x: 500, duration: 4, ease: "sine.inOut" }, 0);
rise(words("#each"), 2.4);
sink(words("#each"), 3.55);

// the taskbar stays until the window is open, and is back at the end of nothing
tl.fromTo("#bar", { yPercent: 105 }, { yPercent: 0, duration: 1.1 }, 3.5);

// 4 to 8: the light
show("#light", 4, 8.35);
rise(words("#light"), 4.1, 0.14);
tl.to("#tray", { color: "#60e5a0", duration: 0.25, ease: "none" }, 5);
tl.fromTo("#tray", { scale: 1 }, { scale: 1.5, duration: 0.18, yoyo: true, repeat: 1, ease: "power2.out" }, 5);
tl.fromTo("#trayglow", { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 1.6 }, 5);
tl.fromTo("#cursor", { x: 1300, y: 760 }, { x: 1690, y: 1020, duration: 1.1, ease: "power3.inOut" }, 6.3).set("#cursor", { autoAlpha: 1 }, 6.3);
tl.to("#cursor", { scale: 0.82, duration: 0.1, yoyo: true, repeat: 1, ease: "power1.inOut", transformOrigin: "0 0" }, 7.45);
sink(words("#light"), 7.05);
tl.to("#cursor", { autoAlpha: 0, duration: 0.3 }, 8.1);

// 8 to 12: the window
show("#open", 7.6, 12.1);
tl.fromTo("#window", { scale: 0.03, x: 480, y: 560, opacity: 0 }, { scale: 1, x: 0, y: 0, opacity: 1, duration: 0.95 }, 7.62);
rise(words("#open"), 8.1);
tl.to("#window", { scale: 1.045, duration: 3.2, ease: "none" }, 8.6);
tl.to("#bar", { yPercent: 105, duration: 0.5, ease: "power3.in" }, 11.4);
sink(words("#open"), 11.45);
tl.to("#window", { x: -2100, duration: 0.6, ease: "power3.in" }, 11.45);

// 12 to 16: the bird
show("#bird", 12, 16.1);
tl.fromTo("#birdwipe img", { scale: 1.12 }, { scale: 1, duration: 4, ease: "none" }, 12).fromTo("#birdcut", { scale: 1.12 }, { scale: 1, duration: 4, ease: "none" }, 12);
tl.set("#birdedge", { autoAlpha: 0 }, 12).set("#birdedge", { autoAlpha: 1 }, 13);
tl.fromTo("#birdwipe", { clipPath: "inset(0 0 0 0px)" }, { clipPath: "inset(0 0 0 1920px)", duration: 1, ease: "power2.inOut" }, 13).fromTo("#birdedge", { x: 0 }, { x: 1920, duration: 1, ease: "power2.inOut" }, 13);
rise(words("#bird").slice(0, 1), 13.5).fromTo(words("#bird")[1], { yPercent: 115 }, { yPercent: 0 }, 14.1).fromTo(words("#bird")[2], { yPercent: 115 }, { yPercent: 0 }, 14.6);

// 16 to 24: the kinds
show("#kinds", 16, 24.1);
$$(".kind").forEach((k, i) => {
  const at = 16 + i * 2;
  const pics = [...k.querySelectorAll(".shot")];
  tl.fromTo(k.querySelector(".glow"), { opacity: 0 }, { opacity: 0.8, duration: 1.2 }, at);
  tl.set(k, { visibility: "hidden" }, 0).set(k, { visibility: "visible" }, at).set(k, { visibility: "hidden" }, at + 2);
  rise(k.querySelectorAll(".line > span"), at);
  pics.forEach((p, n) => {
    tl.fromTo(p, { x: 1300, rotation: [5, 9, 7][n], opacity: 1 }, { x: 0, rotation: [0, 3, -4][n], duration: 0.85 }, at + n * 0.08);
    tl.to(p, { x: -46, duration: 1.1, ease: "none" }, at + 0.95);
  });
});

// 24 to 30: all of them
show("#all", 24, 30.1);
tl.fromTo("#wall", { rotationX: 32, rotationZ: -9, yPercent: -30, scale: 1.25 }, { yPercent: -66, rotationX: 24, scale: 0.98, duration: 6, ease: "none" }, 24);
tl.fromTo("#veil", { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power2.out" }, 25.4);
tl.fromTo(words("#all")[0], { yPercent: 115 }, { yPercent: 0 }, 25.5).fromTo(words("#all")[1], { yPercent: 115 }, { yPercent: 0 }, 26.5);
sink(words("#all"), 29.45);
tl.to("#wall", { opacity: 0, duration: 0.5, ease: "none" }, 29.55);

// 30 to 34: it stays
show("#stay", 30, 34.6);
tl.fromTo("#night", { scale: 1.12, opacity: 0 }, { scale: 1.02, duration: 4.6, ease: "none" }, 30).to("#night", { opacity: 1, duration: 0.8, ease: "none" }, 30);
rise(words("#stay").slice(0, 2), 30.05, 0.12);
words("#stay").slice(2).forEach((w, i) => tl.fromTo(w, { yPercent: 115 }, { yPercent: 0 }, 31.5 + i * 0.5));

// 34 to 38.5: the numbers
show("#flood", 33.9, 39);
tl.fromTo("#floodfill", { scale: 0 }, { scale: 2.1, duration: 0.95, ease: "power3.inOut" }, 33.75).set("#flood", { visibility: "visible" }, 33.75);
rise(words("#flood").slice(0, 1), 34.3);
$$("#nums .cell").forEach((c, i) => {
  tl.fromTo(c, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" }, 34.5 + i * 0.25);
  rise(c.querySelectorAll(".line > span"), 34.5 + i * 0.25);
});
tl.fromTo("#nums", { y: 14 }, { y: -14, duration: 4.2, ease: "none" }, 34.4);
tl.fromTo("#measured", { opacity: 0 }, { opacity: 1, duration: 0.5 }, 35.6);
tl.to("#flood", { clipPath: "inset(0 0 100% 0)", duration: 0.6, ease: "power3.inOut" }, 38.4).set("#flood", { clipPath: "none" }, 0);

// 38.5 to 43: the story
show("#story", 38.3, 43.1);
tl.fromTo("#codetext", { y: 330, opacity: 0 }, { y: 30, duration: 4.4, ease: "none" }, 38.6).to("#codetext", { opacity: 1, duration: 0.8, ease: "none" }, 38.7).to("#codetext", { opacity: 0, duration: 0.4, ease: "none" }, 42.55);
rise(words("#story").slice(0, 4), 38.75, 0.1);
rise(words("#story").slice(4), 40);
sink(words("#story"), 42.5);

// 43 to 48: the name
show("#end", 43, 60);
tl.fromTo("#endglow", { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 0.9, duration: 1.8 }, 43);
tl.fromTo("#endmark .arrow", { y: 46, scale: 0.2, transformOrigin: "50% 100%" }, { y: 0, scale: 1, duration: 1, ease: "back.out(1.8)", stagger: 0.06 }, 43);
rise(words("#end"), 43.35, 0.22);
tl.to("#endmark", { scale: 1.06, duration: 1, yoyo: true, repeat: 3, ease: "sine.inOut" }, 44.4);

window.LENGTH = 48;
window.seek = (t) => {
  // Returns nothing: a timeline is an object that a promise would wait for.
  tl.time(t, false);
};
window.ready = Promise.all([document.fonts.load('600 20px "Schibsted Grotesk"'), document.fonts.load('400 20px "Schibsted Grotesk"'), document.fonts.load('700 20px "Schibsted Grotesk"'), document.fonts.load('400 20px "Martian Mono"'), ...[...document.images].map((i) => i.decode())]).then(() => window.seek(0));
if (location.hash === "#play") window.ready.then(() => tl.play());
