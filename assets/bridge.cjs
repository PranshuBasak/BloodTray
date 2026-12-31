'use strict';
// The server that one phone talks to. It does one thing for one phone, once the user has allowed that
// phone on the PC, and ends with the session or with BloodTray, however that ends.
//
// The rules: nothing but the first page without the secret of the session. The secrets are compared in
// constant time. Only devices of the same private network, and after the pairing only the one phone.
const crypto = require('node:crypto'), fs = require('node:fs'), http = require('node:http'), https = require('node:https');
const net = require('node:net'), path = require('node:path');
const lines = require('node:readline').createInterface({input: process.stdin});
const send = data => process.stdout.write(JSON.stringify(data) + '\n');

/** The port of a link that stays the same. Any other link has a free port. */
const REUSED = 47658;
/** What a phone may send at once in each mode, in bytes. */
const limits = {phone: 0, speaker: 0, wificam: 640000, wifimic: 16384, clipboard: 65536, second: 0, touchpad: 2048};
const MOST_CONNECTIONS = 24, MOST_OF_ONE = 12, MOST_A_SECOND = 150, MOST_WATCHERS = 6;
/** How long without a sign of the phone, before and after the pairing, and how long at all. */
const PAIRING = 180000, SILENCE = 20000, LONGEST = 7200000;

let config, store, client, peer, code, approved = false, last = Date.now(), frame, text = '', view = '', origin = '', entry;
let tick = 0, hits = 0, revision = 0, latest = 0, frames = 0, since = Date.now(), fps = 0, shown = 0;
const secret = n => crypto.randomBytes(n).toString('base64url');
const route = '/' + secret(20) + '/', filesKey = secret(24) + '/';
const audio = [], watchers = new Set(), connections = new Map();

const digest = value => crypto.createHash('sha256').update(value).digest();
/** Whether two texts are equal, in a time that does not tell how much of them is. */
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && crypto.timingSafeEqual(digest(a), digest(b));

const near = new net.BlockList();
near.addSubnet('10.0.0.0', 8);
near.addSubnet('172.16.0.0', 12);
near.addSubnet('192.168.0.0', 16);
near.addSubnet('127.0.0.0', 8);
const isNear = address => net.isIPv4(address || '') && near.check(address);

/** Ends the session and says why. */
let ending = false;
function end(why) {
  if (ending) return;
  ending = true;
  send({ended: why});
  process.stdout.write('', () => process.exit());
}

function reply(res, status, data = '', type = 'text/plain; charset=utf-8') {
  if (res.headersSent) return res.destroy();
  res.writeHead(status, {
    'Content-Type': type, 'Content-Length': Buffer.byteLength(data), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src 'self' blob:; media-src blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  });
  res.end(data);
}

/** A picture of the phone's camera, for the programs on this PC that watch and for BloodTray's page. */
function publish(image) {
  frame = image;
  const now = Date.now();
  if (++frames && now - since >= 1000) { fps = Math.round(1000 * frames / (now - since)); frames = 0; since = now; }
  for (const res of watchers) {
    if (res.writableNeedDrain || res.destroyed) continue;
    res.write('--bloodtrayframe\r\nContent-Type: image/jpeg\r\nContent-Length: ' + image.length + '\r\n\r\n');
    res.write(image);
    res.write('\r\n');
  }
  if (process.stdout.writableLength < 100000 && now - shown >= 90) {
    send({jpeg: image.toString('base64'), fps});
    shown = now;
  }
}

/** The page with the files, whose address is a secret of its own, as a download has no header. */
function files(suffix, req, res) {
  if (!approved || req.socket.remoteAddress !== peer) return reply(res, 403);
  if (req.method === 'POST' && (req.headers.origin !== origin || req.headers['x-bloodtray'] !== '1')) return reply(res, 403);
  last = Date.now();
  store.answer(suffix, config.pages.phone, req, res);
}

function receive(req, res) {
  const done = (...args) => reply(res, ...args);
  const mode = config.mode, from = req.socket.remoteAddress;
  req.on('error', () => {});
  if (typeof req.headers.host !== 'string' || 'https://' + req.headers.host !== origin) return done(404);
  if (Math.floor(Date.now() / 1000) !== tick) { tick = Math.floor(Date.now() / 1000); hits = 0; }
  if (++hits > (config.rate || MOST_A_SECOND)) return done(429);
  // Only this page can be bookmarked. One of an earlier session cannot post to a new one.
  if (req.method === 'GET' && same(req.url, entry)) {
    return done(200, config.pages.mobile.replace('__MODE__', () => mode).replace('__LANG__', config.en ? 'en' : 'cs').replace('__API__', () => route), 'text/html; charset=utf-8');
  }
  const parts = /^(\/[^/]{1,64}\/)(?:p\/([^/]{1,64}\/))?([^]*)$/.exec(req.url);
  if (!parts || !same(parts[1], route)) return done(404);
  if (parts[2] !== undefined) return mode === 'phone' && same(parts[2], filesKey) ? files(parts[3], req, res) : done(404);
  const action = parts[3], id = req.headers['x-bloodtray'];
  // What is short has to come at once.
  const timer = setTimeout(() => req.destroy(), 10000);
  req.on('close', () => clearTimeout(timer));
  if (req.method !== 'POST' || req.headers.origin !== origin || typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) return done(403);
  if (action === 'pair' && !client) {
    client = id;
    peer = from;
    code = String(crypto.randomInt(100000, 1000000));
    const device = req.headers['x-device'];
    const browser = config.bookmark && /^[a-f0-9]{32}$/.test(device) ? digest(device).toString('hex') : '';
    last = Date.now();
    send({pair: code, ip: from, browser});
  }
  if (!client) return done(403);
  if (!same(client, id) || from !== peer) return done(409);
  if (action === 'bye') { done(200); return end('bye'); }
  if (action === 'pair') { if (approved) last = Date.now(); return done(200, approved ? 'ok' : code); }
  if (!approved) return done(403);
  last = Date.now();
  if (action === 'ping') return done(200);
  if (action === 'get') return give(mode, req, res);
  if (action === 'clear' && mode === 'wificam') {
    latest = Math.max(latest, Number(req.headers['x-sequence']) || 0);
    frame = null;
    for (const one of watchers) one.end();
    send({clear: true});
    return done(200);
  }
  if (action !== 'put' || !limits[mode]) return done(404);
  take(mode, req, res);
}

/** What the phone asks for again and again. */
function give(mode, req, res) {
  if (mode === 'phone') return reply(res, 200, route + 'p/' + filesKey);
  if (mode === 'speaker') return audio.length ? reply(res, 200, Buffer.concat(audio.splice(0)), 'application/octet-stream') : nothing(res);
  if (mode !== 'second' && mode !== 'clipboard') return reply(res, 404);
  if (req.headers['x-revision'] === String(revision)) return nothing(res);
  res.setHeader('X-Revision', String(revision));
  if (mode === 'clipboard') return reply(res, 200, text);
  return frame ? reply(res, 200, frame, 'image/jpeg') : nothing(res);
}

function nothing(res) {
  res.writeHead(204, {'Cache-Control': 'no-store'});
  res.end();
}

/** What the phone sends: a picture, sound, a text or a movement. */
function take(mode, req, res) {
  const most = limits[mode], chunks = [];
  let n = 0;
  if (Number(req.headers['content-length']) > most) { res.on('finish', () => req.destroy()); return reply(res, 413); }
  req.on('data', part => { n += part.length; if (n <= most) chunks.push(part); else req.destroy(); });
  req.on('end', () => {
    // BloodTray does not keep up: better nothing than a heap that grows.
    if (n > most || process.stdout.writableLength > 1048576) return reply(res, 429);
    const body = Buffer.concat(chunks);
    if (mode === 'wificam') {
      if (n < 4 || body.readUInt16BE() !== 0xffd8) return reply(res, 400);
      const sequence = Number(req.headers['x-sequence'] || latest + 1);
      if (Number.isSafeInteger(sequence) && sequence > latest) { latest = sequence; publish(body); }
    } else if (mode === 'wifimic') {
      if (n % 2 !== 0) return reply(res, 400);
      send({pcm: body.toString('base64')});
    } else if (mode === 'clipboard') {
      send({copy: body.toString()});
    } else {
      try { send({input: JSON.parse(body.toString())}); } catch { return reply(res, 400); }
    }
    reply(res, 200);
  });
}

/** Lets in who may talk to this server at all. */
function admit(socket) {
  const from = socket.remoteAddress, mine = connections.get(from) || 0;
  if (!isNear(from) || mine >= MOST_OF_ONE || (approved && from !== peer)) return socket.destroy();
  connections.set(from, mine + 1);
  socket.on('close', () => {
    const left = connections.get(from) - 1;
    if (left > 0) connections.set(from, left);
    else connections.delete(from);
  });
}

function listen() {
  const {ip, cert, key, mode} = config;
  const server = https.createServer({
    key, cert, minVersion: 'TLSv1.2', handshakeTimeout: 8000, headersTimeout: 8000, keepAliveTimeout: 5000, maxHeaderSize: 8192,
    requestTimeout: mode === 'phone' ? LONGEST : 12000, connectionsCheckingInterval: 2000
  }, receive);
  server.maxConnections = MOST_CONNECTIONS;
  server.on('connection', admit);
  server.on('tlsClientError', () => {});
  server.on('error', error => end(error.code === 'EADDRINUSE' ? 'port' : 'network'));
  const reused = /^[0-9a-f]{32}$/.test(config.bookmark || '');
  entry = reused ? '/open/' + config.bookmark + '/' : route;
  server.listen(reused ? config.port || REUSED : 0, ip, () => {
    origin = 'https://' + ip + ':' + server.address().port;
    send({url: origin + entry, view, fingerprint: new crypto.X509Certificate(cert).fingerprint256});
  });
}

/** What a program on this PC, such as OBS, shows the camera with. Only this PC reaches it. */
function listenHere() {
  const secretPath = '/' + secret(24);
  const page = '<!doctype html><title>BloodTray</title><style>body{background:black;margin:0}img{width:100%;height:100%;object-fit:contain;position:fixed;inset:0}</style><img alt=""><script>const img=document.querySelector("img");function connect(){img.src=location.pathname+"/stream"}img.onerror=()=>{img.removeAttribute("src");setTimeout(connect,900)};connect();setInterval(async()=>{try{const r=await fetch(location.pathname+"/status");if(r.status===204){img.removeAttribute("src")}else if(!img.hasAttribute("src")){connect()}}catch{img.removeAttribute("src")}},750)</script>';
  const local = http.createServer({headersTimeout: 8000, requestTimeout: 12000}, (req, res) => {
    const slash = req.url.indexOf('/', 1), key = slash < 0 ? req.url : req.url.slice(0, slash), what = slash < 0 ? '' : req.url.slice(slash + 1);
    if (req.headers.host !== '127.0.0.1:' + local.address().port || req.method !== 'GET' || !same(key, secretPath)) return reply(res, 404);
    if (what === '') return reply(res, 200, page, 'text/html');
    if (what === 'status') return frame ? reply(res, 200) : nothing(res);
    if (what === 'frame') return frame ? reply(res, 200, frame, 'image/jpeg') : nothing(res);
    if (what !== 'stream') return reply(res, 404);
    if (watchers.size >= MOST_WATCHERS) return reply(res, 429);
    res.writeHead(200, {'Content-Type': 'multipart/x-mixed-replace; boundary=bloodtrayframe', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
    res.flushHeaders();
    watchers.add(res);
    res.on('close', () => watchers.delete(res));
  });
  local.maxConnections = MOST_CONNECTIONS;
  local.on('error', () => end('network'));
  local.listen(0, '127.0.0.1', () => { view = 'http://127.0.0.1:' + local.address().port + secretPath; listen(); });
}

function start() {
  const {ip, mode} = config;
  if (!Object.hasOwn(limits, mode) || !isNear(ip)) return end('network');
  config.pages = {};
  for (const page of ['mobile', 'phone']) config.pages[page] = fs.readFileSync(path.join(__dirname, page + '.html'), 'utf8');
  if (mode === 'phone') {
    store = require('./files.cjs')({folder: config.folder, send, reply, limits: config.limits, lasts: config.lasts});
    store.hear({files: config.files, note: config.note});
  }
  if (mode === 'wificam') listenHere();
  else listen();
}

lines.on('line', line => {
  const message = JSON.parse(line);
  if (!config) { config = message; return start(); }
  if (client && !approved && typeof message.allow === 'string' && same(message.allow, code)) {
    approved = true;
    last = Date.now();
    // The time of a session with files counts from here.
    if (store) store.hear({extend: true});
    send({ready: true});
  }
  if (store) store.hear(message);
  if (!approved) return;
  if (message.sound) { audio.push(Buffer.from(message.sound, 'base64')); if (audio.length > 4) audio.shift(); }
  if (message.frame) { frame = Buffer.from(message.frame, 'base64'); revision++; }
  if (typeof message.text === 'string') { text = message.text; revision++; }
});
lines.on('close', () => process.exit());
process.on('uncaughtException', () => end('network'));
setInterval(() => {
  if (store && approved) {
    store.tell();
    if (!store.running()) end('time');
  } else if (Date.now() - last > (approved ? SILENCE : PAIRING)) end(approved ? 'silence' : 'nobody');
}, 1000);
setTimeout(() => { if (config?.mode !== 'phone') end('time'); }, LONGEST);
