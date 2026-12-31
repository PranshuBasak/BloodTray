'use strict';
// For the tests: a relay on 127.0.0.1 that hands a file on as the public one does, once. It prints its port,
// and for each address on stdin it opens that twice and prints what came: status, bytes and name.
const http = require('node:http'), waiting = new Map();
const server = http.createServer((req, res) => {
  if (req.method === 'PUT') {
    if (waiting.has(req.url)) { res.writeHead(400); return res.end('[ERROR] in use\n'); }
    waiting.set(req.url, {req, res});
    res.writeHead(200);
    return res.write('[INFO] Waiting for 1 receiver(s)...\n');
  }
  const from = waiting.get(req.url);
  if (!from) { res.writeHead(404); return res.end(); }
  waiting.delete(req.url);
  from.res.write('[INFO] Start sending to 1 receiver(s)!\n');
  res.writeHead(200, {'Content-Length': from.req.headers['content-length'], 'Content-Disposition': from.req.headers['content-disposition']});
  from.req.pipe(res);
  res.on('finish', () => from.res.end('[INFO] All receiver(s) was/were received successfully.\n'));
});
server.listen(0, '127.0.0.1', () => console.log(server.address().port));
require('node:readline').createInterface({input: process.stdin}).on('line', async line => {
  for (let i = 0; i < 2; i++) {
    const got = await fetch(line), name = /UTF-8''(.*)$/.exec(got.headers.get('content-disposition') || '');
    console.log(got.status + ' ' + (await got.arrayBuffer()).byteLength + ' ' + (name ? name[1] : ''));
  }
}).on('close', () => process.exit());
