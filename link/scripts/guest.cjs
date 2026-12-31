'use strict';
// For the tests of `session_live_tests.blood`: a phone that is let in, fetches the file that is offered and
// sends one back. The address of the page and the certificate are in a file, and what it got goes to stdout.
const https = require('node:https');
const {url, ca, name} = JSON.parse(require('node:fs').readFileSync(process.argv[2], 'utf8'));
const origin = new URL(url).origin, id = 'e'.repeat(32);

function ask(at, method, body, key = id) {
  return new Promise((resolve, reject) => {
    const req = https.request(origin + at, {method, ca, headers: {Origin: origin, 'X-BloodTray': key}}, res => {
      const parts = [];
      res.on('data', part => parts.push(part));
      res.on('end', () => resolve({status: res.statusCode, text: Buffer.concat(parts).toString()}));
    });
    req.on('error', reject);
    req.end(body);
  });
}

(async () => {
  const page = await ask(new URL(url).pathname, 'GET');
  const route = page.text.match(/const api='([^']+)'/)[1];
  while ((await ask(route + 'pair', 'POST')).text !== 'ok') await new Promise(resolve => setTimeout(resolve, 50));
  const home = (await ask(route + 'get', 'POST')).text;
  const list = JSON.parse((await ask(home + 'files', 'GET')).text);
  const file = await ask(home + 'file/' + list.files[0].id, 'GET');
  const sent = await ask(home + 'upload/' + encodeURIComponent(name), 'POST', 'from the phone', '1');
  await ask(home + 'note', 'POST', 'a note', '1');
  console.log(JSON.stringify({note: list.portal, name: list.files[0].name, file: file.text, status: sent.status, saved: JSON.parse(sent.text).name}));
  await ask(route + 'bye', 'POST');
})().catch(error => { console.error(error); process.exit(1); });
