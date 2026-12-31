'use strict';
// `send.cjs` with a relay of its own on 127.0.0.1. Nothing here ever reaches a public service.
const assert = require('node:assert/strict'), fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const test = require('node:test'), {once} = require('node:events'), {spawn} = require('node:child_process');
const script = path.join(__dirname, '..', '..', 'assets', 'send.cjs');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const WAITS = '[INFO] Waiting for 1 receiver(s)...\n', STARTS = '[INFO] Start sending to 1 receiver(s)!\n';
const ENDS = '[INFO] All receiver(s) was/were received successfully.\n';

/** A folder, a relay that does `act` with each request, and the script told to send `sample` to it. */
async function rig(t, sample, act, url) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'bloodtray-send-'));
  const file = path.join(folder, 'Příběh #1.dat');
  fs.writeFileSync(file, sample);
  const relay = http.createServer((req, res) => act(req, res, file));
  relay.listen(0, '127.0.0.1');
  await once(relay, 'listening');
  const child = spawn(process.execPath, [script], {windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']});
  t.after(() => { child.kill(); relay.closeAllConnections(); relay.close(); fs.rmSync(folder, {recursive: true}); });
  const said = [];
  let left = '';
  child.stdout.on('data', part => {
    left += part;
    for (let at; (at = left.indexOf('\n')) >= 0; left = left.slice(at + 1)) said.push(JSON.parse(left.slice(0, at)));
  });
  const ended = once(child, 'exit');
  child.stdin.write(JSON.stringify({url: url || `http://127.0.0.1:${relay.address().port}/secret`, file, size: sample.length}) + '\n');
  return {child, said, file, ended: async () => { const [code] = await ended; return code; }};
}

test('nothing is sent before somebody opens the link, and then all of it, once', async t => {
  const sample = Buffer.from(Array.from({length: 1200781}, (_, i) => i % 251));
  let open, head, early = 0;
  const opened = new Promise(resolve => { open = resolve; });
  const run = await rig(t, sample, async (req, res) => {
    head = req;
    const parts = [];
    let sending = false;
    req.on('data', part => { parts.push(part); if (!sending) early += part.length; });
    res.writeHead(200);
    res.write(WAITS);
    await opened;
    sending = true;
    res.write(STARTS);
    await once(req, 'end');
    assert.deepEqual(Buffer.concat(parts), sample);
    res.end(ENDS);
  });
  while (!run.said.length) await pause(10);
  assert.deepEqual(run.said, [{step: 'waiting'}]);
  await pause(100);
  assert.equal(early, 0);
  open();
  assert.equal(await run.ended(), 0);
  assert.deepEqual([run.said[1], run.said.at(-1)], [{step: 'sending'}, {step: 'done'}]);
  assert.equal(head.method + ' ' + head.url, 'PUT /secret');
  assert.equal(head.headers['content-length'], '1200781');
  assert.match(head.headers['content-disposition'], /filename="P__b_h _1\.dat"; filename\*=UTF-8''P%C5%99/);
});

for (const [name, act, why] of [
  ['refuses', (req, res) => { res.statusCode = 400; res.end('[ERROR] in use'); }, 'server'],
  ['sends the phone elsewhere', (req, res) => { res.writeHead(302, {Location: 'http://127.0.0.1:1/'}); res.end(); }, 'server'],
  ['breaks off', (req, res) => { res.writeHead(200); res.write(WAITS); setTimeout(() => res.destroy(), 50); }, 'network|aborted'],
  ['says it failed', (req, res) => { res.writeHead(200); res.end(WAITS + STARTS + '[ERROR] aborted'); }, 'aborted'],
  ['ends early', (req, res) => { res.writeHead(200); res.end(WAITS); }, 'aborted'],
  ['talks without end', (req, res) => { res.writeHead(200); res.write('x'.repeat(20000)); }, 'aborted'],
]) {
  test('a relay that ' + name, async t => {
    const run = await rig(t, Buffer.from('hello'), act);
    assert.equal(await run.ended(), 1);
    assert.match(run.said.at(-1).error, new RegExp('^(' + why + ')$'));
  });
}

test('a file that changed since the link was made is not sent', async t => {
  let came = 0;
  const run = await rig(t, Buffer.from('hello'), async (req, res, file) => {
    req.on('data', part => { came += part.length; });
    req.on('error', () => {});
    res.writeHead(200);
    res.write(WAITS);
    await pause(50);
    fs.writeFileSync(file, 'other');
    fs.utimesSync(file, new Date(), new Date(Date.now() + 5000));
    res.write(STARTS);
  });
  assert.equal(await run.ended(), 1);
  assert.equal(run.said.at(-1).error, 'changed');
  assert.equal(came, 0);
});

test('only HTTPS, or this PC', async t => {
  for (const url of ['http://example.invalid/x', 'http://127.0.0.1.example.invalid/', 'ftp://127.0.0.1/', 'https://a:b@example.invalid/', 'x']) {
    const run = await rig(t, Buffer.from('hello'), () => assert.fail(), url);
    assert.equal(await run.ended(), 1);
    assert.equal(run.said.at(-1).error, 'address');
  }
});

test('it ends with BloodTray', async t => {
  const run = await rig(t, Buffer.from('hello'), (req, res) => { res.writeHead(200); res.write(WAITS); });
  while (!run.said.length) await pause(10);
  run.child.stdin.destroy();
  assert.equal(await run.ended(), 2);
});
