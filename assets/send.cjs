'use strict';
// Sends one file through a relay that hands it on to whoever opens the link first, and keeps nothing.
// An open stdin belongs to BloodTray: when BloodTray goes, however it goes, so does this.
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');

/** Only HTTPS, or a server on this PC, which the tests use. */
function allowed(url) {
  try {
    const at = new URL(url);
    return !at.username && !at.password && (at.protocol === 'https:' || (at.protocol === 'http:' && at.hostname === '127.0.0.1'));
  } catch {
    return false;
  }
}

function transfer(url, file, size, report) {
  return new Promise((resolve, reject) => {
    if (!allowed(url)) throw new Error('address');
    const name = path.basename(file);
    const encoded = encodeURIComponent(name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16));
    const fallback = name.replace(/[^A-Za-z0-9._ -]/g, '_');
    const fd = fs.openSync(file, 'r');
    const before = fs.fstatSync(fd);
    if (!before.isFile() || !size || before.size !== size) {
      fs.closeSync(fd);
      throw new Error('changed');
    }
    const input = fs.createReadStream(file, {fd, end: size - 1, highWaterMark: 131072});
    let status = '', started = false, done = false, last = 0;
    const client = url.startsWith('https:') ? https : http;
    const req = client.request(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(size),
        'Content-Disposition': 'attachment; filename="' + fallback + '"; filename*=UTF-8\'\'' + encoded,
        'Cache-Control': 'no-store'
      }
    });
    let timer = setTimeout(() => finish('timeout'), 30000);
    function finish(error) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      input.destroy();
      req.destroy();
      if (error) reject(new Error(error));
      else resolve();
    }
    req.on('error', () => finish('network'));
    input.on('error', () => finish('read'));
    req.on('response', res => {
      if (res.statusCode !== 200) return finish('server');
      res.on('error', () => finish('network'));
      res.setEncoding('utf8');
      res.on('data', chunk => {
        status += chunk;
        if (status.length > 16384 || /\[ERROR\]|aborted/i.test(status)) return finish('aborted');
        if (!started && status.includes('Waiting for') && !status.includes('Start sending')) {
          clearTimeout(timer);
          timer = setTimeout(() => finish('expired'), 30 * 60 * 1000);
          report('waiting');
        }
        if (!started && status.includes('Start sending')) {
          started = true;
          clearTimeout(timer);
          const now = fs.fstatSync(fd);
          if (now.mtimeMs !== before.mtimeMs || now.size !== size) return finish('changed');
          report('sending');
          req.setTimeout(180000, () => finish('timeout'));
          input.on('data', () => {
            if (Date.now() - last >= 250) {
              last = Date.now();
              report(String(input.bytesRead));
            }
          });
          input.pipe(req);
        }
      });
      res.on('end', () => finish(started && input.bytesRead === size && status.includes('received successfully') ? null : 'aborted'));
    });
    // The relay tells its status before the response ends. Nothing of the file is read before somebody
    // has opened the link, also not of one that is smaller than a buffer of the network.
    req.flushHeaders();
  });
}
module.exports = transfer;

if (require.main === module) {
  // The link is a secret, so it comes on stdin: every program can see the arguments of this one.
  const lines = require('node:readline').createInterface({input: process.stdin});
  const say = message => fs.writeSync(1, JSON.stringify(message) + '\n');
  lines.once('line', line => {
    const {url, file, size} = JSON.parse(line);
    transfer(url, file, size, step => say(/^\d+$/.test(step) ? {sent: Number(step)} : {step}))
      .then(() => { say({step: 'done'}); process.exit(0); }, error => { say({error: error.message}); process.exit(1); });
  });
  lines.on('close', () => process.exit(2));
}
