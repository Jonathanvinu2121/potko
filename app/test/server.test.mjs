// The app and the server are written apart. What the app asks for has to exist on the other side, by the
// same name: every address (GET /orders/12/receipt) and every live action (order.addItems).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { APP, filesUnder, sources, textsOf, traverse } from './source.mjs';
import { describe } from '../src/lib/audit.js';

const SERVER = path.join(APP, '..', 'server', 'src');
const files = sources();

// The server's addresses: router.get('/orders/:id', …) under the place its file is mounted at.
const index = readFileSync(path.join(SERVER, 'index.js'), 'utf8');
const mounts = [...index.matchAll(/app\.use\('([^']*)', require\('\.\/routes\/(\w+)'\)\)/g)];
const offered = mounts.flatMap(([, at, file]) =>
  [...readFileSync(path.join(SERVER, 'routes', `${file}.js`), 'utf8').matchAll(/router\.(get|post|put|patch|delete)\('([^']+)'/g)].map(([, method, address]) => ({
    method: method.toUpperCase(),
    parts: `${at}${address}`.split('/').filter(Boolean),
  }))
);
offered.push({ method: 'GET', parts: ['health'] });

const answers = (method, address) => {
  const parts = address.split('?')[0].split('/').filter(Boolean);
  return offered.some((o) => o.method === method && o.parts.length === parts.length && o.parts.every((part, i) => part.startsWith(':') || parts[i].includes('*') || part === parts[i]));
};

test('every address the app asks for exists on the server', () => {
  const missing = [];
  let seen = 0;
  for (const { name, tree } of files) {
    traverse(tree, {
      CallExpression({ node }) {
        if (node.callee.name !== 'api') return;
        const [where, options] = node.arguments;
        const given = options?.properties?.find((p) => p.key?.name === 'method');
        const methods = given ? textsOf(given.value) : ['GET'];
        // An address and a method chosen together (new: POST /areas, else: PATCH /areas/7) go in pairs.
        const together = where?.type === 'ConditionalExpression' && given?.value.type === 'ConditionalExpression';
        textsOf(where).forEach((address, i) => {
          if (!address.startsWith('/')) return;
          for (const method of methods.filter((_, m) => !together || m === i)) {
            seen += 1;
            if (!answers(method, address)) missing.push(`${name}:${node.loc.start.line}  ${method} ${address}`);
          }
        });
      },
    });
  }
  assert.deepEqual(missing, []);
  assert.ok(seen > 90, `only ${seen} calls were found`);
});

// Names such as order.addItems: said to the server, heard from it, or read in its audit log.
const NAME = /^(table|order|item|waiter|bill|payment|discount|approval|chef)\.[a-z]\w*$/i;
const serverText = filesUnder(SERVER).map((file) => readFileSync(file, 'utf8'));
const taken = new Set(serverText.flatMap((text) => [...text.matchAll(/\bws\.on\('([\w.]+)'/g)].map((m) => m[1])));
const written = new Set(serverText.flatMap((text) => [...text.matchAll(/'([\w]+\.[\w]+)'/g)].map((m) => m[1])));

test('every live action the app sends, and every event it waits for, is one of the server’s', () => {
  const sent = new Set();
  const unknown = [];
  for (const { name, tree } of files.filter((f) => f.name !== 'src/lib/audit.js')) {
    traverse(tree, {
      StringLiteral({ node, parent }) {
        if (!NAME.test(node.value)) return;
        const heard = parent.type === 'CallExpression' && (parent.callee.name ?? parent.callee.property.name) === 'on';
        if (!heard) sent.add(node.value);
        if (!(heard ? written : taken).has(node.value)) unknown.push(`${name}:${node.loc.start.line}  ${node.value}`);
      },
    });
  }
  assert.deepEqual(unknown, []);
  assert.ok(sent.size > 25, `only ${sent.size} actions were found`);
  // The other way round: an action nobody sends is dead weight on the server, unless a phone with an
  // older app still does.
  const olderApps = ['table.close', 'payment.mark'];
  assert.deepEqual([...taken].filter((action) => NAME.test(action) && !sent.has(action)), olderApps);
});

test('the audit log says everything the server writes into it in words', () => {
  const requests = ['request', 'approved', 'rejected', 'withdrawn'].flatMap((step) => ['discount', 'cancel', 'void', 'refund'].map((what) => `${what}.${step}`)); // ${type}.request
  const recorded = new Set([...requests, 'receipt.print', 'receipt.share']);
  for (const text of serverText) {
    for (const [, names] of text.matchAll(/(?:\baction: |\bnote\(req, )([^,\n]+)/g)) for (const [, name] of names.matchAll(/'(\w+\.\w+)'/g)) recorded.add(name);
  }
  assert.ok(recorded.size > 70, `only ${recorded.size} kinds of entry were found`);
  const bare = (action) => action.replace(/[._]/g, ' '); // what an entry without words of its own shows
  assert.deepEqual([...recorded].filter((action) => describe({ action, old: {}, new: {} }) === bare(action)), []);
});
