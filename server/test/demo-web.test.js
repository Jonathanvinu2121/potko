// The public demo serves the web app and its server from one address (POTKO_WEB_DIR, src/index.js). There
// /overview is a page when the browser opens it, and a call when the app asks for it.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

process.env.POTKO_WEB_DIR = path.join(__dirname, '..', 'landing'); // any folder with a page in it; read when the server loads
const { startAll, signIn } = require('./helpers');

const PAGE = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'; // what a browser asks for when it opens an address
let app, rohan;
const ask = (address, accept = '*/*') => fetch(app.base + address, { headers: { accept, authorization: `Bearer ${rohan.token}` } });

before(async () => {
  app = await startAll();
  rohan = await signIn(app.base, 'M-102', 'manager', { live: false });
});
after(() => app.stop());

test('an address is a page for the browser and an answer for the app', async () => {
  for (const address of ['/overview', '/orders', '/more/menu', '/role']) {
    const page = await ask(address, PAGE);
    assert.equal(page.status, 200, address);
    assert.match(page.headers.get('content-type'), /html/, address);
  }
  const answer = await ask('/overview');
  assert.match(answer.headers.get('content-type'), /json/);
  assert.ok((await answer.json()).today);
});

test('going back in the browser shows the page, never the answer to a call kept under the same address', async () => {
  for (const address of ['/overview', '/sync', '/orders/999999', '/menu/import/template?kind=items&format=csv']) {
    const answer = await ask(address);
    assert.equal(answer.headers.get('cache-control'), 'no-store', address);
  }
  // Nor does a call get the page that was kept.
  assert.match((await ask('/overview', PAGE)).headers.get('vary') ?? '', /accept/i);
});

test('a picture may be kept: it never changes', async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)]);
  const { id } = (await rohan.post('/images', { data: png.toString('base64') })).data;
  assert.match((await ask(`/images/${id}`, 'image/avif,image/webp,*/*;q=0.8')).headers.get('cache-control'), /immutable/);
});
