// Every address the app sends somebody to has a page behind it, and every page knows its place.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { APP, filesUnder, sources, textsOf, traverse } from './source.mjs';
import { crumbsFor } from '../src/lib/crumbs.js';
import { ROLE_LABEL, homeFor } from '../src/lib/roles.js';
import * as paths from '../src/lib/paths.js';

// app/(manager)/more/staff/[id].js → /more/staff/[id]
const pages = filesUnder(path.join(APP, 'app'))
  .map((file) => path.relative(path.join(APP, 'app'), file).replace(/\\/g, '/').replace(/\.js$/, ''))
  .filter((name) => !/(^|\/)_layout$/.test(name) && !name.startsWith('+'))
  .map((name) => `/${name.split('/').filter((part) => !/^\(.*\)$/.test(part) && part !== 'index').join('/')}`);

// A part written out in the app must be written so in the address of a page; a part known only while the
// app runs (*) may stand for any.
const exists = (address) => {
  const parts = address.split('?')[0].split('/').filter(Boolean);
  return pages.some((page) => {
    const own = page.split('/').filter(Boolean);
    return own.length === parts.length && own.every((part, i) => (parts[i].includes('*') ? true : part === parts[i]));
  });
};

test('two groups of pages never hold the same address', () => {
  assert.deepEqual(pages.filter((page, i) => pages.indexOf(page) !== i), []);
  assert.ok(pages.length > 60);
});

test('every address in the code leads to a page', () => {
  const dead = [];
  let seen = 0;
  const check = (file, node, where) => {
    for (const text of textsOf(where)) {
      if (!text.startsWith('/')) continue;
      seen += 1;
      if (!exists(text)) dead.push(`${file}:${node.loc.start.line}  ${text}`);
    }
  };
  for (const { name, tree } of sources()) {
    traverse(tree, {
      // router.push('/orders'), router.replace(...), router.navigate(...), router.dismissTo(...), across(...)
      CallExpression({ node }) {
        const { object, property } = node.callee;
        if ((object?.name === 'router' && ['push', 'replace', 'navigate', 'dismissTo'].includes(property.name)) || node.callee.name === 'across') check(name, node, node.arguments[0]);
      },
      // <Redirect href="/role" />, <Link href=...>
      JSXAttribute({ node }) {
        if (node.name.name === 'href') check(name, node, node.value);
      },
      // { label: 'Orders', href: '/orders' }
      ObjectProperty({ node }) {
        if (['href', 'home', 'list'].includes(node.key.name)) check(name, node, node.value);
      },
    });
  }
  assert.deepEqual(dead, []);
  assert.ok(seen > 120, `only ${seen} addresses were found`);
});

test('the shared table and bill screens have a page in every workspace', () => {
  for (const [name, set] of Object.entries(paths)) {
    for (const [key, to] of Object.entries(typeof set === 'function' ? { bill: set } : set)) {
      const address = typeof to === 'function' ? to('*') : to;
      assert.ok(exists(address), `${name}.${key}: ${address}`);
    }
  }
});

test('everybody has a first page', () => {
  for (const role of Object.keys(ROLE_LABEL)) assert.ok(exists(homeFor(role)), `${role}: ${homeFor(role)}`);
  assert.equal(homeFor('nobody'), '/role');
});

test('the path in the header names every page, and each step of it can be opened', () => {
  const signIn = ['/', '/role', '/login', '/setup', '/server'];
  for (const page of pages.filter((p) => !signIn.includes(p))) {
    const address = page.replace(/\[\w+\]/g, '12');
    const trail = crumbsFor(address, 'This page', '/overview');
    for (const step of trail.slice(0, -1)) assert.ok(exists(step.href), `${address} has a dead step: ${step.href}`);
    assert.equal(trail.at(-1).href, undefined, `${address} links to itself`);
    assert.ok(trail.every((step) => step.label && !/^\d+$/.test(step.label)), `${address}: ${trail.map((s) => s.label).join(' › ')}`);
    assert.equal(new Set(trail.map((step) => step.href)).size, trail.length, `${address} has a step twice`);
  }
});

test('the path of a few pages, as on the design boards', () => {
  const said = (address, title, tablet) => crumbsFor(address, title, '/new-order', tablet).map((step) => step.label).join(' › ');
  assert.equal(said('/more/staff/12', 'Maya'), 'More › Staff › Maya');
  assert.equal(said('/new-order/tables', undefined, true), 'New order › Dine-in');
  assert.equal(said('/kitchen/7', 'Dine-in T9'), 'Kitchen › Dine-in T9');
  assert.equal(said('/customise'), 'New Order › Settings');
});
