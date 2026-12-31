'use strict';
// The files between the phone and the PC, for one session of `bridge.cjs`.
//
// A name that comes from the phone is never part of a path here: what is received goes into a file that
// is called by a number, and BloodTray gives it its name, which never replaces another file. What can be
// fetched is only what the user has chosen on the PC, by numbers that are never used twice.
const fs = require('node:fs');
const path = require('node:path');

const GB = 1073741824;
const LIMITS = {file: 2 * GB, all: 8 * GB, count: 1000, name: 1000, note: 65536, uploads: 3, downloads: 8, spare: 200 * 1048576};
/** How long a session takes new requests, and how much longer what is under way may take. */
const LASTS = 900000, LONGEST = 7200000;
/** How long a transfer may stand still, and how long BloodTray has to give a file its name. */
const STILL = 30000, NAMING = 20000;

module.exports = function store({folder, send, reply, limits = {}, lasts = LASTS}) {
  const most = {...LIMITS, ...limits};
  let files = [], revision = 1, note = '', until = Date.now() + lasts;
  let next = 0, used = 0, received = 0, sent = 0, uploads = 0, downloads = 0;
  let done = 0, total = 0, last = '', failed = false, told = '';
  const naming = new Map();

  const seconds = () => Math.max(0, Math.ceil((until - Date.now()) / 1000));
  const open = () => Date.now() < until;
  const busy = () => uploads + downloads > 0;
  /** Whether the session goes on: it is open, or ends what was begun in time. */
  const running = () => open() || (busy() && Date.now() < until + LONGEST);

  /** Tells BloodTray how things stand, if that has changed. */
  function tell() {
    const state = {seconds: seconds(), received, sent, busy: uploads + downloads, done, total, last, failed};
    const text = JSON.stringify(state);
    if (text !== told) {
      told = text;
      send({status: state});
    }
  }

  function list(req, res) {
    const changed = Number(req.headers['x-revision']) !== revision;
    const shown = changed ? files.map(({id, name, size}) => ({id, name, size})) : null;
    reply(res, 200, JSON.stringify({files: shown, revision, seconds: seconds(), portal: note}), 'application/json');
  }

  function fetchFile(id, req, res) {
    const file = files.find(one => one.id === id);
    if (!file) return reply(res, 404);
    if (downloads >= most.downloads) return reply(res, 429);
    downloads++;
    let size = 0, over = false;
    const finish = ok => {
      if (over) return;
      over = true;
      downloads--;
      last = file.name;
      failed = !ok;
      if (ok) sent++;
      if (!busy()) done = total = 0;
      tell();
    };
    fs.open(file.path, 'r', (error, fd) => {
      if (error) { finish(false); return reply(res, 404); }
      fs.fstat(fd, (error, info) => {
        if (error || !info.isFile()) { fs.close(fd, () => {}); finish(false); return reply(res, 404); }
        size = info.size;
        total += size;
        const fallback = file.name.replace(/[^A-Za-z0-9._ -]/g, '_');
        const encoded = encodeURIComponent(file.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16));
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream', 'Content-Length': size, 'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
          'Content-Disposition': 'attachment; filename="' + fallback + '"; filename*=UTF-8\'\'' + encoded
        });
        if (size === 0) { fs.close(fd, () => {}); res.end(); return finish(true); }
        const input = fs.createReadStream(null, {fd, start: 0, end: size - 1, highWaterMark: 131072});
        let gone = 0;
        res.setTimeout(STILL, () => res.destroy());
        input.on('data', part => { gone += part.length; done += part.length; });
        // A file that has become shorter meanwhile: the phone sees a broken transfer, not a whole file.
        input.on('error', () => res.destroy());
        input.on('end', () => { if (gone < size) res.destroy(); });
        res.on('close', () => { input.destroy(); finish(gone === size && res.writableFinished); });
        input.pipe(res);
      });
    });
  }

  /** The name that the phone gives a file, or nothing if it cannot be one. */
  function nameOf(text) {
    let name;
    try { name = decodeURIComponent(text); } catch { return ''; }
    if (!name || Buffer.byteLength(name) > most.name || /[\\/\0]/.test(name) || /^\.*$/.test(name.trim())) return '';
    return name;
  }

  function upload(text, req, res) {
    // Browsers only read an answer once what they send has gone, but it need not all come.
    const refuse = status => { reply(res, status); req.resume(); setTimeout(() => req.destroy(), 5000).unref(); };
    const name = nameOf(text);
    if (!name) return refuse(400);
    const length = req.headers['content-length'];
    if (req.headers['transfer-encoding'] || !/^\d{1,15}$/.test(length || '')) return refuse(411);
    const size = Number(length);
    if (size > most.file || used + size > most.all || received + uploads >= most.count) return refuse(413);
    if (uploads >= most.uploads) return refuse(429);
    uploads++;
    used += size;
    total += size;
    const id = ++next, target = path.join(folder, String(id));
    let came = 0, over = false, output;
    const finish = (status, body, type) => {
      if (over) return;
      over = true;
      uploads--;
      failed = status !== 201;
      last = failed ? name : last;
      if (failed) used -= size;
      else received++;
      if (!busy()) done = total = 0;
      tell();
      if (res.destroyed) return;
      reply(res, status, body, type);
    };
    /** Takes away what has come of the file. Only then does the phone hear of it. */
    const drop = status => {
      if (over) return;
      req.unpipe();
      req.resume();
      const away = () => fs.unlink(target, () => finish(status));
      if (!output || output.closed) return away();
      output.once('close', away);
      output.destroy();
    };
    fs.statfs(folder, (error, disk) => {
      if (error) return finish(500);
      if (disk.bavail * disk.bsize < size + most.spare) { req.resume(); return finish(507); }
      output = fs.createWriteStream(target, {flags: 'wx', mode: 0o600});
      output.on('error', error => drop(error.code === 'ENOSPC' ? 507 : 500));
      req.setTimeout(STILL, () => req.destroy());
      req.on('data', part => {
        came += part.length;
        done += part.length;
        if (came > size) drop(400);
      });
      req.on('error', () => drop(500));
      req.on('close', () => { if (!req.complete || came !== size) drop(500); });
      output.on('finish', () => {
        if (over || came !== size) return drop(500);
        output.once('close', () => {
          if (output.errored) return;
          // BloodTray writes it through to the disk: Node may not, with the few rights that it has here.
          const timer = setTimeout(() => { naming.delete(id); drop(500); }, NAMING);
          naming.set(id, saved => {
            clearTimeout(timer);
            naming.delete(id);
            if (!saved) return drop(500);
            last = saved;
            finish(201, JSON.stringify({name: saved}), 'application/json');
          });
          send({received: {id, name, size}});
        });
      });
      req.pipe(output);
    });
  }

  function takeNote(req, res) {
    const parts = [];
    let n = 0;
    req.on('data', part => { n += part.length; if (n <= most.note) parts.push(part); else req.destroy(); });
    req.on('end', () => {
      if (n > most.note) return;
      send({note: Buffer.concat(parts).toString()});
      reply(res, 200, 'ok');
    });
  }

  /** Answers a request for `suffix`, which is what follows the secret part of the address. */
  function answer(suffix, page, req, res) {
    if (!open()) return reply(res, 403);
    if (req.method === 'GET') {
      if (suffix === '') return reply(res, 200, page, 'text/html; charset=utf-8');
      if (suffix === 'files') return list(req, res);
      const file = /^file\/(\d{1,9})$/.exec(suffix);
      return file ? fetchFile(Number(file[1]), req, res) : reply(res, 404);
    }
    if (req.method !== 'POST') return reply(res, 404);
    if (suffix === 'note') return takeNote(req, res);
    const name = /^upload\/([^/?#]+)$/.exec(suffix);
    return name ? upload(name[1], req, res) : reply(res, 404);
  }

  /** What BloodTray says: the chosen files, a text for the phone, the name of a file, more time. */
  function hear(message) {
    if (Array.isArray(message.files)) { files = message.files; revision++; }
    if (typeof message.note === 'string') note = message.note;
    if (message.saved) naming.get(message.saved.id)?.(message.saved.name);
    if (message.extend === true && open()) until = Date.now() + lasts;
    tell();
  }

  return {answer, hear, tell, running, busy};
};
