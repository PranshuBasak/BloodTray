// The launch film of 1.0 as one timeline on a grid of 120 beats a minute. window.seek(seconds) shows a moment of it.
const ARROW = "M50 3.8L68.9 22.6L62.4 29.4L55.1 22.4V44.9L50 50L44.9 44.9V22.4L37.6 29.4L31.1 22.6Z";
const mark = () => `<svg class="mark" viewBox="0 0 100 100" width="100%" height="100%">${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 50 50)"><path class="arrow" d="${ARROW}"/></g>`).join("")}</svg>`;
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
for (const id of ["#tray", "#endmark", "#spmark"]) $(id).innerHTML = mark();

const SITES = ["YouTube", "TikTok", "Twitch", "Kick", "Instagram", "X", "Streamable", "Dailymotion"];
$("#sites").innerHTML = SITES.map((s) => `<div>${s}</div>`).join("");
const MODES = ["touchpad.", "speaker.", "microphone.", "webcam.", "screen."];
$("#as").innerHTML = MODES.map((m) => `<div class="as">${m}</div>`).join("");
$("#speaker").insertAdjacentHTML("afterbegin", [0, 1, 2, 3].map(() => `<div class="abs ring" style="left:56px;top:300px;width:300px;height:300px;border-radius:50%;border:6px solid #f5263a"></div>`).join(""));
$("#mic").innerHTML = Array.from({ length: 11 }, (_, i) => `<div class="abs voice" style="left:${41 + i * 31}px;top:250px;width:18px;height:400px;border-radius:9px;background:${i % 2 ? "#f5263a" : "#f7f7fa"}"></div>`).join("");
$("#reel").innerHTML = Array.from({ length: 22 }, (_, i) => `<div class="thumb" style="background-position:${-((i * 37) % 300)}px ${-30 - ((i * 23) % 110)}px"></div>`).join("");
// The top folders of the picture of the disk map, each a piece of it: left, top, width, height.
const PIECES = [[0, 0, 587, 560], [590, 0, 235, 560], [829, 0, 314, 343], [1147, 0, 222, 343], [829, 346, 280, 214], [1113, 346, 144, 214], [1261, 346, 108, 214]];
$("#map").innerHTML = PIECES.map(([x, y, w, h]) => `<div class="piece" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;background-position:${-x}px ${-y}px"></div>`).join("");
const BARS = 48;
$("#bars").innerHTML = Array.from({ length: BARS }, (_, i) => `<div class="abs eq" style="left:${i * 40 + 5}px;bottom:0;width:30px;height:560px;transform-origin:50% 100%;border-radius:6px 6px 0 0;background:linear-gradient(#f5263a,#d20a2240)"></div>`).join("");
const WALL = "ytvideo capture disk mixer crop phone translate voice screenshot cutout tiktokvideo palette clipping countdown duplicate twitchvideo gif narration resize sorter kickaudio netcheck effects ocr touchpad compress display normalize instagramvideo json limiter second convert uninstall qr denoise twittervideo wificam gradient clicker speaker mp4 contrast microphone restore ytaudio blur password streamablevideo wifimic shades filelink fit clipboard bass dailymotionvideo antiscreenshare reframe imageinfo volume symbols tiktokaudio rotate watch mega speed avatar kickvideo tempo paper vcrop border units twitchaudio extract sharpen case mute fade uuid instagramaudio pixel frame lines voicesplit color fps jpeg epoch repeat twitteraudio silence finder percent vsize streamableaudio mono draw b64 turn dailymotionaudio count urlencode".split(" ");
if (new Set(WALL).size !== 103) throw new Error(`the wall has ${new Set(WALL).size} tools`);
$("#wall").innerHTML = WALL.map((id) => `<img src="../out/video/pictures/wall-${id}.webp">`).join("");
// site/content/facts.json, in the words of the site.
$("#nums").innerHTML = [["0.3 s", "from the click to the window"], ["8.2 MB", "for the whole program"], ["148 MB", "of memory"], ["&lt; 0.7 %", "of one processor core while it waits"]]
  .map(([n, t]) => `<div class="cell" style="border-top:3px solid #fff;padding-top:18px"><div class="num"><div class="line"><span>${n}</span></div></div><div style="font-size:38px;margin-top:8px"><div class="line"><span>${t}</span></div></div></div>`)
  .join("");
$("#measured").textContent = "Measured on one Windows 11 PC, December 2026.";

const tl = gsap.timeline({ paused: true, defaults: { ease: "expo.out", duration: 0.9 } });
const show = (id, from, to) => tl.set(id, { visibility: "visible" }, from).set(id, { visibility: "hidden" }, to);
const rise = (what, at, gap = 0.09) => tl.fromTo(what, { yPercent: 118 }, { yPercent: 0, stagger: gap }, at);
const sink = (what, at) => tl.to(what, { yPercent: -118, duration: 0.42, ease: "power3.in", stagger: 0.04 }, at);
const words = (id) => $$(`${id} .line > span`);
/** What a timeline cannot say: drawn anew for each moment. */
const drawn = [];

// 0 to 4: a heartbeat, and a word for each beat. The first picture is what stands still before anyone presses play.
const BEATS = [-1.5, -0.75, 0, 0.75, 1.5, 2.25];
const bump = (x, at, wide, high) => high * Math.exp(-(((x - at) / wide) ** 2));
const heart = (x) => BEATS.reduce((y, b) => y + bump(x - b, -0.13, 0.028, 22) + bump(x - b, -0.03, 0.011, -46) + bump(x - b, 0, 0.012, 285) + bump(x - b, 0.034, 0.013, -96) + bump(x - b, 0.17, 0.04, 40), 0);
const ease = (x) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
drawn.push((t) => {
  $("#trace").style.visibility = t < 4.4 ? "visible" : "hidden";
  if (t >= 4.4) return;
  const down = ease((t - 3) / 0.65);
  const y0 = 760 + (984 - 760) * down;
  const points = [];
  for (let x = -10; x <= 1930; x += 2) {
    // The newest is at the right edge; 640 pixels are a second. It stands a little ahead, so that the first beat is seen at once.
    points.push(`${x},${(y0 - heart(t + 0.42 - (1920 - x) / 640) * (1 - down)).toFixed(1)}`);
  }
  $("#pulse").setAttribute("d", `M${points.join("L")}`);
  $("#pulse").setAttribute("stroke-width", (9 - 7 * down).toFixed(2));
  $("#trace").style.opacity = String(1 - ease((t - 3.9) / 0.5));
});
show("#beat", 0, 3.7);
gsap.set("#beat", { visibility: "visible" });
$$(".verb").forEach((e, i) => {
  gsap.set(e, { autoAlpha: i === 0 ? 1 : 0, transformOrigin: "0 60%" });
  if (i > 0) tl.fromTo(e, { autoAlpha: 1, scale: 1.09 }, { scale: 1, duration: 0.5, immediateRender: false }, i * 0.75);
  if (i < 3) tl.set(e, { autoAlpha: 0 }, (i + 1) * 0.75);
  else tl.to(e, { y: -60, autoAlpha: 0, duration: 0.4, ease: "power3.in" }, 3.05);
});
for (const at of [0, 0.75, 1.5, 2.25]) tl.fromTo("#beatglow", { opacity: 0.95 }, { opacity: 0.35, duration: 0.7, ease: "power2.out", immediateRender: at === 0 }, at);
tl.to("#beatglow", { opacity: 0, duration: 0.5 }, 3);
tl.fromTo("#bar", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4, ease: "none" }, 3.45);

// 4 to 8: the icon beats
gsap.set("#cursor", { autoAlpha: 0 });
show("#light", 4, 8.35);
rise(words("#light"), 4, 0.14);
tl.to("#tray", { color: "#f5263a", duration: 0.2, ease: "none" }, 5);
for (const at of [5, 6, 7]) for (const [k, size] of [[0, 1.55], [0.2, 1.3]]) tl.fromTo("#tray", { scale: 1 }, { scale: size, duration: 0.09, yoyo: true, repeat: 1, ease: "power2.out", immediateRender: false }, at + k);
tl.fromTo("#trayglow", { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 1.4 }, 5);
tl.fromTo("#cursor", { x: 1250, y: 740 }, { x: 1690, y: 1020, duration: 1.1, ease: "power3.inOut" }, 6.3).set("#cursor", { autoAlpha: 1 }, 6.3);
tl.to("#cursor", { scale: 0.82, duration: 0.1, yoyo: true, repeat: 1, ease: "power1.inOut", transformOrigin: "0 0" }, 7.45);
sink(words("#light"), 7.1);
tl.to("#cursor", { autoAlpha: 0, duration: 0.3 }, 8.1);

// 8 to 12: the window
show("#open", 7.6, 12.05);
tl.fromTo("#window", { scale: 0.03, x: 440, y: 550, opacity: 0, rotationY: -34 }, { scale: 1, x: 0, y: 0, opacity: 1, rotationY: -9, duration: 1 }, 7.62);
tl.to("#window", { rotationY: 0, scale: 1.03, duration: 2.9, ease: "sine.inOut" }, 8.62);
rise(words("#open"), 8.05, 0.16);
tl.to("#bar", { yPercent: 105, duration: 0.45, ease: "power3.in" }, 11.3);
sink(words("#open"), 11.4);
tl.to("#window", { scale: 2.6, opacity: 0, duration: 0.55, ease: "power3.in", transformOrigin: "50% 45%" }, 11.52);

// 12 to 16: the last seconds
show("#clip", 12, 16.6);
tl.fromTo("#coast", { scale: 1.22, x: 90 }, { scale: 1.08, x: -40, duration: 4.6, ease: "none" }, 12);
tl.fromTo("#flash", { opacity: 0.9 }, { opacity: 0, duration: 0.5, ease: "power2.out" }, 12);
rise(words("#happened"), 12.1);
tl.fromTo("#reel", { x: -48 }, { x: -648, duration: 2, ease: "none" }, 12);
tl.fromTo("#keys .key", { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.1 }, 12.9);
tl.to("#keys .key", { y: 9, boxShadow: "0 1px 0 #a9a9b3, 0 14px 30px #0009", backgroundColor: "#f5263a", color: "#fff", duration: 0.09, ease: "none" }, 13.92);
tl.to("#flash", { opacity: 0.55, duration: 0.05, ease: "none" }, 14).to("#flash", { opacity: 0, duration: 0.4, ease: "power2.out" }, 14.05);
sink(words("#happened"), 13.6);
rise(words("#keep"), 14);
tl.fromTo("#last", { opacity: 0, scaleX: 0.02, transformOrigin: "100% 50%" }, { opacity: 1, scaleX: 1, duration: 0.7 }, 14);
rise(words("#lastlabel"), 14.25);
$$("#reel .thumb").forEach((e, i) => tl.to(e, i * 214 - 648 < 1050 ? { opacity: 0.22, duration: 0.4, ease: "none" } : { y: 0, duration: 0.4 }, 14));

// 16 to 20: downloads
show("#load", 15.85, 20.6);
tl.fromTo("#load", { clipPath: "circle(0px at 1490px 830px)" }, { clipPath: "circle(2100px at 1490px 830px)", duration: 0.75, ease: "power3.in" }, 15.6).set("#load", { visibility: "visible" }, 15.6);
rise(words("#load").slice(0, 1), 16.1);
tl.fromTo("#yt", { x: 1200, rotation: 9 }, { x: 0, rotation: 2, duration: 1 }, 16.15).to("#yt", { rotation: 0.5, duration: 3, ease: "none" }, 17.15);
tl.set("#sites", { y: 183 }, 0);
SITES.forEach((_, i) => {
  if (i > 0) tl.to("#sites", { y: 183 - i * 122, duration: 0.32, ease: "power3.out" }, 16.5 + i * 0.375);
  tl.fromTo($("#sites").children[i], { opacity: 0.4 }, { opacity: 1, duration: 0.12, ease: "none" }, 16.5 + i * 0.375);
  if (i < SITES.length - 1) tl.to($("#sites").children[i], { opacity: 0.4, duration: 0.12, ease: "none" }, 16.5 + (i + 1) * 0.375);
});
tl.fromTo("#mp4", { scale: 0 }, { scale: 1, duration: 0.6, ease: "back.out(2)" }, 18).fromTo("#mp3", { scale: 0 }, { scale: 1, duration: 0.6, ease: "back.out(2)" }, 18.5);

// 20 to 26: the phone
show("#mobile", 19.9, 26);
tl.fromTo("#mobile", { clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0% 0 0 0)", duration: 0.55, ease: "power3.inOut" }, 19.75).set("#mobile", { visibility: "visible" }, 19.75).set("#mobile", { backgroundColor: "#0b0b0e" }, 0);
rise(words("#mobile"), 20.1, 0.12);
tl.fromTo("#phone", { y: 1000, rotation: 10 }, { y: 0, rotation: 0, duration: 1.1 }, 20);
MODES.forEach((_, i) => {
  const at = 21 + i;
  const word = $$(".as")[i];
  const mode = $$(".mode")[i];
  tl.fromTo(word, { yPercent: 125 }, { yPercent: 0, duration: 0.5 }, at);
  tl.set(mode, { opacity: 1 }, i === 0 ? 20 : at);
  if (i === MODES.length - 1) return;
  tl.to(word, { yPercent: -125, duration: 0.25, ease: "power3.in" }, at + 0.8);
  tl.set(mode, { opacity: 0 }, at + 1);
});
for (const i of [1, 2, 3, 4]) tl.fromTo("#phone", { scale: 1 }, { scale: 1.035, duration: 0.08, yoyo: true, repeat: 1, ease: "power2.out", immediateRender: false }, 21 + i);
tl.fromTo("#helpers", { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "none" }, 23);
drawn.push((t) => {
  if (t > 8.5) gsap.set("#cursor", { autoAlpha: 0 });
  if (t < 20 || t > 26) return;
  // The finger and the pointer it moves.
  const a = (t - 20.6) * 5.2;
  const [x, y] = [Math.sin(a) * 96, Math.sin(a * 2) * 130];
  $("#finger").style.transform = `translate(${x}px, ${y}px)`;
  if (t > 20.6 && t < 22) gsap.set("#cursor", { x: 1010 + x * 1.5, y: 250 + y * 0.9, scale: 1.7, autoAlpha: Math.min(1, (t - 20.6) * 5) });
  $$(".ring").forEach((r, i) => {
    const p = ((t * 1 + i / 4) % 1 + 1) % 1;
    r.style.transform = `scale(${0.5 + p * 1.7})`;
    r.style.opacity = String((1 - p) * 0.9);
  });
  $$(".voice").forEach((v, i) => (v.style.transform = `scaleY(${0.12 + 0.88 * Math.abs(Math.sin(t * 9 + i * 1.7) * Math.sin(t * 5.3 + i * 0.6)) * (1 - Math.abs(i - 5) / 8)})`));
});
tl.fromTo("#cam", { scale: 1.12 }, { scale: 1, duration: 1.2, ease: "none" }, 24);

// 26 to 30: text from a picture
show("#read", 26, 30);
tl.fromTo("#night", { scale: 1.1 }, { scale: 1.02, duration: 4, ease: "none" }, 26);
rise(words("#drag"), 26.05);
tl.fromTo("#pick", { width: 0, height: 0, opacity: 1 }, { width: 590, height: 226, duration: 0.8, ease: "power2.inOut" }, 26.5).set("#pick", { opacity: 0 }, 0).set("#pick", { opacity: 1 }, 26.5);
drawn.push((t) => {
  if (t < 26.2 || t > 28) return;
  gsap.set("#cursor", { x: 976 - 8 + gsap.getProperty("#pick", "width"), y: 80 - 6 + gsap.getProperty("#pick", "height"), scale: 1, autoAlpha: t < 27.7 ? 1 : 0 });
});
sink(words("#drag"), 27.05);
rise(words("#text"), 27.5);
tl.fromTo("#pick", { backgroundColor: "#f5263acc" }, { backgroundColor: "#f5263a22", duration: 0.5, immediateRender: false }, 27.5);
tl.fromTo("#slip", { x: 620, y: -460, scale: 0.4, opacity: 0 }, { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.8 }, 27.5);
sink(words("#text"), 28.4);
rise(words("#yours"), 28.75);
tl.to("#fr", { yPercent: -100, opacity: 0, duration: 0.3, ease: "power3.in" }, 28.45).fromTo("#en", { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.6 }, 28.75);
tl.fromTo("#google", { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "none" }, 28.6);

// 30 to 33: the disk map
show("#drive", 30, 33);
rise(words("#drive").slice(0, 3), 30.02, 0.08);
$$(".piece").forEach((p, i) => tl.fromTo(p, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: "back.out(1.4)" }, 30.25 + i * 0.125));
tl.fromTo("#map", { scale: 0.8 }, { scale: 0.83, duration: 1.25, ease: "none" }, 30.25);
tl.to("#map", { scale: 1.5, x: 10, y: 60, duration: 0.7, ease: "power3.inOut" }, 31.4).to("#map", { scale: 1.56, duration: 1, ease: "none" }, 32.1);
rise(words("#there"), 31.75);
tl.to(".piece:not(:first-child)", { opacity: 0.25, duration: 0.4, ease: "none" }, 31.6);

// 33 to 36: the mixer
show("#mix", 33, 36);
rise(words("#mix"), 33.02, 0.1);
tl.fromTo("#mixer", { x: 1150, rotation: 6 }, { x: 0, rotation: 0, duration: 0.9 }, 33.05).to("#mixer", { x: -24, duration: 2, ease: "none" }, 33.95);
drawn.push((t) => {
  if (t < 33 || t > 36.1) return;
  const beat = Math.exp(-((t % 0.5) / 0.5) * 3.2);
  $$(".eq").forEach((b, i) => {
    const low = Math.exp(-i / 9);
    const v = 0.1 + 0.62 * beat * low + 0.5 * Math.abs(Math.sin(t * 6.1 + i * 0.83) * Math.sin(t * 3.7 + i * 2.1)) * (1 - low * 0.6);
    b.style.transform = `scaleY(${Math.min(1, v).toFixed(4)})`;
  });
});

// 36 to 42: all of them, counted
show("#all", 36, 42);
tl.fromTo("#wall", { rotationX: 30, rotationZ: -8, yPercent: -34, scale: 1.3 }, { yPercent: -62, rotationX: 22, rotationZ: -5, scale: 0.92, duration: 5.2, ease: "none" }, 36);
tl.fromTo("#veil", { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "power2.out" }, 36.6);
tl.fromTo("#count", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.5 }, 36.75);
rise(words("#tools"), 37);
drawn.push((t) => ($("#count").textContent = String(Math.round(60 + 43 * gsap.parseEase("power2.inOut")(Math.min(1, Math.max(0, (t - 37) / 1.95)))))));
tl.fromTo("#count", { scale: 1.12, color: "#f5263a" }, { scale: 1, color: "#f7f7fa", duration: 0.8, immediateRender: false }, 39);
sink(words("#tools"), 39.6);
rise(words("#icon"), 40);
tl.to("#wall", { scale: 0.02, rotationX: 0, rotationZ: 40, opacity: 0, duration: 0.75, ease: "power3.in" }, 41.2);
tl.to("#count", { opacity: 0, scale: 0.6, duration: 0.35, ease: "power3.in" }, 41.55);
sink(words("#icon"), 41.5);

// 42 to 46: it stays
show("#stay", 42, 46.6);
tl.fromTo("#milky", { scale: 1.12, opacity: 0 }, { scale: 1.02, duration: 4.6, ease: "none" }, 42).to("#milky", { opacity: 1, duration: 0.7, ease: "none" }, 42);
rise(words("#stay").slice(0, 2), 42.05, 0.12);
words("#stay").slice(2).forEach((w, i) => tl.fromTo(w, { yPercent: 118 }, { yPercent: 0 }, 43.5 + i * 0.5));

// 46 to 50: the numbers
show("#flood", 45.75, 50.6);
tl.fromTo("#floodfill", { scale: 0 }, { scale: 2.1, duration: 0.95, ease: "power3.inOut" }, 45.75);
rise(words("#flood").slice(0, 1), 46.3);
$$("#nums .cell").forEach((c, i) => {
  tl.fromTo(c, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" }, 46.5 + i * 0.25);
  rise(c.querySelectorAll(".line > span"), 46.5 + i * 0.25);
});
tl.fromTo("#nums", { y: 14 }, { y: -10, duration: 4, ease: "none" }, 46.4);
tl.fromTo("#measured", { opacity: 0 }, { opacity: 1, duration: 0.5 }, 47.6);
tl.fromTo("#flood", { clipPath: "inset(0 0 0% 0)" }, { clipPath: "inset(0 0 100% 0)", duration: 0.6, ease: "power3.inOut", immediateRender: false }, 49.85);

// 50 to 54: the language
show("#story", 49.8, 54);
tl.fromTo("#codetext", { y: 260, opacity: 0 }, { y: 20, duration: 4.2, ease: "none" }, 50).to("#codetext", { opacity: 1, duration: 0.7, ease: "none" }, 50.1).to("#codetext", { opacity: 0, duration: 0.35, ease: "none" }, 53.6);
rise(words("#story").slice(0, 3), 50.15, 0.12);
rise(words("#story").slice(3), 51.25, 0.08);
sink(words("#story"), 53.5);

// 54 to 60: the name
show("#end", 54, 70);
tl.fromTo("#endglow", { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 0.9, duration: 1.8 }, 54);
tl.fromTo("#endmark .arrow", { y: 46, scale: 0.2, transformOrigin: "50% 100%" }, { y: 0, scale: 1, duration: 1, ease: "back.out(1.8)", stagger: 0.06 }, 54);
rise(words("#end"), 54.3, 0.2);
for (const at of [56, 57, 58, 59]) for (const [k, size] of [[0, 1.2], [0.2, 1.1]]) tl.fromTo("#endmark", { scale: 1 }, { scale: size, duration: 0.09, yoyo: true, repeat: 1, ease: "power2.out", immediateRender: false }, at + k);
for (const at of [56, 57, 58, 59]) tl.fromTo("#endglow", { opacity: 1 }, { opacity: 0.6, duration: 0.9, ease: "power2.out", immediateRender: false }, at);
tl.fromTo("#end", { scale: 1 }, { scale: 1.035, duration: 6, ease: "none" }, 54);

window.LENGTH = 60;
window.seek = (t) => {
  tl.time(t, false);
  for (const draw of drawn) draw(t);
};
window.ready = Promise.all([...["600", "500", "400", "700"].map((w) => document.fonts.load(`${w} 20px "Schibsted Grotesk"`)), document.fonts.load('400 20px "Martian Mono"'), ...[...document.images].map((i) => i.decode())]).then(() => window.seek(0));
if (location.hash === "#play") {
  window.ready.then(() => {
    const from = performance.now();
    const step = () => { const t = (performance.now() - from) / 1000; window.seek(t); if (t < window.LENGTH) requestAnimationFrame(step); };
    step();
  });
}
