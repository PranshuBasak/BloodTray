'use strict';
// Every mode of `bridge.cjs` on 127.0.0.1, with this test as the phone and as BloodTray. What it needs
// is in the file that it is given: a certificate with its key, the script, an empty folder and a small picture.
const assert = require('node:assert/strict'), http = require('node:https'), fs = require('node:fs'), path = require('node:path');
const net = require('node:net'), tls = require('node:tls'), rl = require('node:readline'), {spawn} = require('node:child_process');
const {once} = require('node:events');
const ME = 'c'.repeat(32), pause = ms => new Promise(resolve => setTimeout(resolve, ms));

/** One run of the script, and one request to it. */
async function begin(cfg, extra) {
  const child = spawn(process.execPath, [...(cfg.flags || []), cfg.script], {windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']});
  const waiting = [], came = [];
  rl.createInterface({input: child.stdout}).on('line', line => {
    const message = JSON.parse(line);
    if (message.status) { run.status = message.status; return; }
    if (message.received && run.name) { run.name(message.received); return; }
    const one = waiting.shift();
    if (one) one(message);
    else came.push(message);
  });
  const run = {
    child,
    write: message => child.stdin.write(JSON.stringify(message) + '\n'),
    next: () => came.length ? Promise.resolve(came.shift()) : new Promise(resolve => waiting.push(resolve)),
    ask(url, {method = 'GET', headers = {}, body, from} = {}) {
      return new Promise((resolve, reject) => {
        const req = http.request(url, {method, headers, ca: cfg.cert, agent: false, servername: '', localAddress: from}, res => {
          const parts = [];
          res.on('data', part => parts.push(part));
          res.on('end', () => resolve({status: res.statusCode, headers: res.headers, body: Buffer.concat(parts)}));
          res.on('error', reject);
        });
        req.on('error', reject);
        req.end(body);
      });
    },
    async stop() {
      if (child.exitCode === null && child.signalCode === null) { const gone = once(child, 'exit'); child.kill(); await gone; }
    }
  };
  const {script, flags, jpeg, ...rest} = cfg;
  run.write({ip: '127.0.0.1', en: false, ...rest, ...extra});
  const first = await run.next();
  if (first.ended) { await run.stop(); return {...run, ended: first.ended}; }
  Object.assign(run, first, {origin: new URL(first.url).origin});
  return run;
}

/** Opens the page and pairs. `op` then asks for one of the actions of the page. */
async function pair(run, mode) {
  const page = (await run.ask(run.url)).body.toString();
  assert(page.includes("mode='" + mode + "'"));
  run.route = page.match(/const api='([^']+)'/)[1];
  new Function(page.split('<script>')[1].split('</script>')[0]);
  run.op = async (action, body = '', status = 200, {id = ME, source = run.origin, headers = {}, from} = {}) => {
    const answer = await run.ask(run.origin + run.route + action, {method: 'POST', headers: {Origin: source, 'X-BloodTray': id, ...headers}, body, from});
    assert.equal(answer.status, status, action);
    return answer;
  };
  await run.op('get', '', 403);
  await run.op('pair', '', 403, {source: 'https://example.invalid'});
  await run.op('pair', '', 403, {id: 'x'});
  const code = (await run.op('pair')).body.toString();
  assert.match(code, /^\d{6}$/);
  const asked = await run.next();
  assert.deepEqual([asked.pair, asked.ip], [code, '127.0.0.1']);
  await run.op('put', '', 403);
  await run.op('pair', '', 409, {id: 'd'.repeat(32)});
  run.write({allow: 'bad'});
  run.write({allow: Number(code)});
  assert.equal((await run.op('pair')).body.toString(), code);
  run.write({allow: code});
  assert((await run.next()).ready);
  assert.equal((await run.op('pair')).body.toString(), 'ok');
  await run.op('get', '', 409, {id: 'b'.repeat(32)});
}

const modes = {
  async clipboard(run) {
    await run.op('put', 'žluť');
    assert.equal((await run.next()).copy, 'žluť');
    await run.op('put', 'x'.repeat(65537), 413);
    run.write({text: 'PC to phone'});
    await pause(40);
    const {body, headers} = await run.op('get');
    assert.equal(body.toString(), 'PC to phone');
    await run.op('get', '', 204, {headers: {'X-Revision': headers['x-revision']}});
  },
  async touchpad(run) {
    await run.op('put', '{"k":"move","x":10}');
    assert.equal((await run.next()).input.x, 10);
    await run.op('put', '{', 400);
    await run.op('get', '', 404);
  },
  async speaker(run) {
    await run.op('put', 'x', 404);
    run.write({sound: 'YWJj'});
    await pause(40);
    assert.equal((await run.op('get')).body.toString(), 'abc');
    await run.op('get', '', 204);
  },
  async second(run) {
    await run.op('put', 'x', 404);
    run.write({frame: 'YWJj'});
    await pause(40);
    const {body, headers} = await run.op('get');
    assert.equal(body.toString(), 'abc');
    await run.op('get', '', 204, {headers: {'X-Revision': headers['x-revision']}});
  },
  async wifimic(run) {
    await run.op('put', Buffer.from([1, 0, 2, 0]));
    assert.equal((await run.next()).pcm, 'AQACAA==');
    await run.op('put', Buffer.from([1, 0, 2]), 400);
    await run.op('get', '', 404);
  },
  async wificam(run, cfg) {
    const jpg = Buffer.from(cfg.jpeg, 'base64');
    await run.op('put', 'no picture', 400);
    await run.op('put', jpg);
    assert.equal((await run.next()).jpeg, cfg.jpeg);
    assert.match(run.view, /^http:\/\/127\.0\.0\.1:\d+\/[\w-]{32}$/);
    assert.equal((await fetch(run.view)).status, 200);
    assert.equal((await fetch(new URL(run.view).origin + '/' + 'a'.repeat(32) + '/frame')).status, 404);
    assert.deepEqual(Buffer.from(await (await fetch(run.view + '/frame')).arrayBuffer()), jpg);
    const feed = await fetch(run.view + '/stream');
    assert.match(feed.headers.get('content-type'), /multipart\/x-mixed-replace/);
    const consume = (async () => {
      let all = Buffer.alloc(0);
      for await (const part of feed.body) all = Buffer.concat([all, part]);
      return all.toString('latin1').split('--bloodtrayframe').length - 1;
    })();
    for (let i = 0; i < 30; i++) await run.op('put', jpg);
    await run.op('clear');
    assert.equal(await consume, 30);
    assert.equal((await fetch(run.view + '/frame')).status, 204);
  }
};

/** The files both ways, and every refusal. */
async function phone(cfg) {
  const from = path.join(cfg.folder, 'from.txt'), later = path.join(cfg.folder, 'later.txt'), work = path.join(cfg.folder, 'work');
  fs.mkdirSync(work, {recursive: true});
  fs.writeFileSync(from, 'from PC');
  fs.writeFileSync(later, '');
  const run = await begin(cfg, {
    mode: 'phone', folder: work, note: 'Here', files: [{id: 1, name: 'Čaj & "žluť".txt', size: 7, path: from}],
    limits: {file: 5000, all: 9000, count: 5, note: 20, uploads: 1}, lasts: 60000
  });
  const taken = [];
  try {
    // The page of the files is a secret that only a paired phone gets.
    const early = await run.ask(run.url.replace(/\/$/, '/p/' + 'a'.repeat(32) + '/files'));
    assert.equal(early.status, 404);
    await pair(run, 'phone');
    const home = (await run.op('get')).body.toString();
    assert(home.startsWith(run.route + 'p/'));
    run.name = ({id, name, size}) => {
      taken.push(name);
      assert.equal(fs.statSync(path.join(work, String(id))).size, size);
      run.write({saved: {id, name: name === 'refused' ? null : 'saved ' + name}});
    };
    const good = {Origin: run.origin, 'X-BloodTray': '1'};
    const call = async (suffix, body, status = 200, headers = good) => {
      const answer = await run.ask(run.origin + home + suffix, {method: body === undefined ? 'GET' : 'POST', headers, body});
      assert.equal(answer.status, status, suffix + ' ' + answer.body.toString().slice(0, 80));
      return answer;
    };
    assert.match((await call('')).body.toString(), /copyNote/);
    const list = JSON.parse((await call('files')).body);
    assert.deepEqual([list.portal, list.files], ['Here', [{id: 1, name: 'Čaj & "žluť".txt', size: 7}]]);
    assert.equal(JSON.parse((await call('files', undefined, 200, {'X-Revision': String(list.revision)})).body).files, null);
    const got = await call('file/1');
    assert.equal(got.body.toString(), 'from PC');
    assert.match(got.headers['content-disposition'], /^attachment; filename="_aj ___lu__\.txt"|^attachment; filename="[\w. -]+"; filename\*=UTF-8''%C4%8Caj/);
    // A file that is taken away cannot be fetched any more, and its number never means another one.
    run.write({files: [{id: 2, name: 'later.txt', size: 0, path: later}]});
    await pause(40);
    await call('file/1', undefined, 404);
    assert.equal((await call('file/2')).body.length, 0);
    for (const wrong of ['file/3', 'file/-1', 'file/1e0', 'file/%2e%2e%2ffiles', 'other', 'upload/x', '..%2ffiles']) await call(wrong, undefined, 404);
    // Notes.
    await call('note', 'to PC');
    assert.equal((await run.next()).note, 'to PC');
    await assert.rejects(call('note', 'x'.repeat(21)));
    // Uploads.
    assert.equal(JSON.parse((await call('upload/' + encodeURIComponent('fotka č. 1.jpg'), 'hello', 201)).body).name, 'saved fotka č. 1.jpg');
    await call('upload/refused', 'hello', 500);
    await call('upload/a.txt', 'hello', 403, {Origin: 'https://example.invalid', 'X-BloodTray': '1'});
    await call('upload/a.txt', 'hello', 403, {Origin: run.origin});
    await call('upload/a.txt', 'hello', 403, {'X-BloodTray': '1'});
    for (const wrong of ['..%2Ffile', '%5Cfile', '..', '.', '...', '%20.%20', 'a%00b', '%FF', 'x'.repeat(1001)]) {
      // A real browser would shorten `..` itself, so the path is sent as it is.
      const answer = await raw(run, cfg, `POST ${home}upload/${wrong} HTTP/1.1\r\nHost: ${new URL(run.origin).host}\r\nOrigin: ${run.origin}\r\nX-BloodTray: 1\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`);
      assert.match(answer, /^HTTP\/1\.1 400/, wrong);
    }
    await call('upload/big', 'x'.repeat(5001), 413);
    const chunked = await raw(run, cfg, `POST ${home}upload/x HTTP/1.1\r\nHost: ${new URL(run.origin).host}\r\nOrigin: ${run.origin}\r\nX-BloodTray: 1\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n0\r\n\r\n`);
    assert.match(chunked, /^HTTP\/1\.1 411/);
    // One that breaks off leaves nothing, and only so many run at once.
    const half = tls.connect({host: '127.0.0.1', port: Number(new URL(run.origin).port), ca: cfg.cert});
    half.on('error', () => {});
    await once(half, 'secureConnect');
    half.write(`POST ${home}upload/half HTTP/1.1\r\nHost: ${new URL(run.origin).host}\r\nOrigin: ${run.origin}\r\nX-BloodTray: 1\r\nContent-Length: 100\r\n\r\nabc`);
    while (!run.status?.busy) await pause(20);
    await call('upload/second', 'hello', 429);
    half.destroy();
    for (let i = 0; fs.existsSync(path.join(work, '3')) || run.status.busy; i++) { assert(i < 100); await pause(20); }
    await call('upload/one', 'x'.repeat(4900), 201);
    await call('upload/two', 'x'.repeat(4900), 413);
    assert.deepEqual(taken, ['fotka č. 1.jpg', 'refused', 'one']);
    assert.equal(run.status.received, 2);
    // What was refused is gone, and the other two are BloodTray's to move.
    assert.deepEqual(fs.readdirSync(work).map(name => fs.statSync(path.join(work, name)).size).sort(), [4900, 5]);
    run.write({extend: true});
    await run.op('bye');
    assert.equal((await run.next()).ended, 'bye');
  } finally { await run.stop(); }
}

/** Sends bytes as they are, and gives the answer. */
function raw(run, cfg, request) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({host: '127.0.0.1', port: Number(new URL(run.origin).port), ca: cfg.cert}, () => socket.write(request));
    let all = '';
    socket.on('data', part => { all += part; });
    socket.on('close', () => resolve(all));
    socket.on('error', error => all ? resolve(all) : reject(error));
  });
}

/** What everybody can do who only reaches the port. */
async function strangers(cfg) {
  const run = await begin(cfg, {mode: 'clipboard'});
  const port = Number(new URL(run.origin).port), sockets = [];
  try {
    assert.equal((await run.ask(run.origin + '/')).status, 404);
    assert.equal((await run.ask(run.url.slice(0, -2) + '/')).status, 404);
    assert.equal((await run.ask(run.url, {headers: {Host: 'example.invalid'}})).status, 404);
    assert.equal((await run.ask(run.url, {method: 'PUT'})).status, 403);
    assert.equal((await run.ask(run.origin + '/' + 'a'.repeat(7000))).status, 404);
    assert.equal((await run.ask(run.origin + '/' + 'a'.repeat(9000))).status, 431);
    // One device cannot take all connections.
    for (let i = 0; i < 20; i++) { const one = net.connect(port, '127.0.0.1'); one.on('error', () => {}); one.on('close', () => { one.gone = true; }); sockets.push(one); }
    await pause(300);
    assert.equal(sockets.filter(one => !one.gone).length, 12);
    const other = await run.ask(run.url, {from: '127.0.0.2'});
    assert.equal(other.status, 200);
    for (const one of sockets) one.destroy();
    await pause(50);
    // After the pairing only the paired phone gets through, also not another one with its secret.
    await pair(run, 'clipboard');
    await assert.rejects(run.op('get', '', 200, {from: '127.0.0.2'}));
    // The end of BloodTray is the end of this.
    const gone = once(run.child, 'exit');
    run.child.stdin.end();
    await gone;
  } finally { for (const one of sockets) one.destroy(); await run.stop(); }
  // A phone that floods is slowed down.
  const flooded = await begin(cfg, {mode: 'clipboard', rate: 3});
  try {
    const states = [];
    for (let i = 0; i < 40; i++) states.push((await flooded.ask(flooded.url)).status);
    assert(states.includes(200) && states.includes(429));
  } finally { await flooded.stop(); }
  // Never on an address that the whole internet reaches.
  for (const ip of ['0.0.0.0', '8.8.8.8', '::', '']) assert.equal((await begin(cfg, {mode: 'clipboard', ip})).ended, 'network');
  assert.equal((await begin(cfg, {mode: 'constructor'})).ended, 'network');
}

async function main() {
  const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  for (const mode of Object.keys(modes)) {
    const run = await begin(cfg, {mode});
    try {
      await pair(run, mode);
      await modes[mode](run, cfg);
      await run.op('bye');
    } finally { await run.stop(); }
  }
  // A link that stays the same: only its page does, not what the page may do.
  let earlier;
  const bookmark = 'a'.repeat(32);
  for (const mode of ['clipboard', 'second']) {
    const run = await begin(cfg, {mode, bookmark, port: cfg.port});
    try {
      assert.equal(new URL(run.url).pathname, '/open/' + bookmark + '/');
      assert.equal(new URL(run.url).port, String(cfg.port));
      const twice = await begin(cfg, {mode, bookmark, port: cfg.port});
      assert.equal(twice.ended, 'port');
      await pair(run, mode);
      assert.notEqual(run.route, earlier);
      if (earlier) assert.equal((await run.ask(run.origin + earlier + 'pair', {method: 'POST', headers: {Origin: run.origin, 'X-BloodTray': ME}})).status, 404);
      earlier = run.route;
    } finally { await run.stop(); }
  }
  await strangers(cfg);
  await phone(cfg);
}
const limit = setTimeout(() => { console.error('too long'); process.exit(2); }, 60000);
main().then(() => { clearTimeout(limit); console.log('ok'); process.exit(0); }, error => { console.error(error); process.exit(1); });
