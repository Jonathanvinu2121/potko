// Faults that a page shows only when somebody is on it, found by reading the source instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { sources, traverse } from './source.mjs';

const files = sources();

// What a browser, a phone and Metro provide by themselves.
const PROVIDED = new Set(
  `window document navigator console setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame
  Math Date JSON Number String Array Object Set Map WeakMap WeakSet Promise Intl Boolean Symbol Error TypeError RangeError RegExp Proxy
  globalThis fetch localStorage sessionStorage encodeURIComponent decodeURIComponent parseInt parseFloat isNaN isFinite Infinity NaN undefined
  URL URLSearchParams Blob File FileReader FormData AbortController AbortSignal TextEncoder TextDecoder ResizeObserver MutationObserver
  getComputedStyle WebSocket performance queueMicrotask structuredClone crypto Uint8Array require module process __DEV__`.split(/\s+/)
);

test('no file uses a name it does not have', () => {
  const missing = [];
  for (const { name, tree } of files) {
    traverse(tree, {
      ReferencedIdentifier(at) {
        const word = at.node.name;
        if (at.isJSXIdentifier() && /^[a-z]/.test(word)) return; // <svg>
        if (!at.scope.hasBinding(word, true) && !PROVIDED.has(word)) missing.push(`${name}:${at.node.loc.start.line}  ${word}`);
      },
    });
  }
  assert.deepEqual(missing, []);
  assert.ok(files.length > 200);
});

test('no file takes something in that it does not use', () => {
  const idle = [];
  for (const { name, tree } of files) {
    traverse(tree, {
      ImportDeclaration(at) {
        for (const given of at.node.specifiers) {
          const binding = at.scope.getBinding(given.local.name);
          if (binding && !binding.referenced) idle.push(`${name}:${at.node.loc.start.line}  ${given.local.name}`);
        }
      },
    });
  }
  assert.deepEqual(idle, []);
});

test('every file is reached from a page, and nothing is left in it that nobody uses', () => {
  const reached = new Set();
  const reach = (name) => {
    const file = files.find((f) => f.name === name);
    if (!file || reached.has(name)) return;
    reached.add(name);
    for (const [, from] of file.text.matchAll(/(?:from|import|require\()\s*['"](\.[^'"]+)['"]/g)) {
      const at = path.posix.join(path.posix.dirname(name), from);
      [at, `${at}.js`, `${at}/index.js`].forEach(reach);
    }
  };
  files.filter((f) => f.name.startsWith('app/')).forEach((f) => reach(f.name));
  assert.deepEqual(files.map((f) => f.name).filter((name) => !reached.has(name)), []);

  const words = files.map((f) => new Set(f.text.match(/\w+/g)));
  const idle = [];
  files.forEach(({ name, tree }, i) => {
    if (name.startsWith('app/')) return; // Expo Router takes what a page gives out
    traverse(tree, {
      Program({ scope }) {
        for (const [word, b] of Object.entries(scope.bindings)) {
          if (b.kind === 'module' || b.constantViolations.length) continue;
          const here = b.referencePaths.some((at) => !at.isExportNamedDeclaration() && !at.parentPath?.isExportSpecifier());
          if (!here && !words.some((set, j) => j !== i && set.has(word))) idle.push(`${name}:${b.identifier.loc.start.line}  ${word}`);
        }
      },
    });
  });
  assert.deepEqual(idle, []);
});

// On a phone a list without this swallows the first tap while the keyboard is open: the keyboard closes and
// nothing else happens. (A browser never shows it.)
test('every list lets a tap through while the keyboard is open', () => {
  const deaf = [];
  let seen = 0;
  for (const { name, tree } of files) {
    traverse(tree, {
      JSXOpeningElement({ node }) {
        const tag = node.name.name ?? node.name.property?.name;
        if (!['ScrollView', 'FlatList', 'SectionList'].includes(tag)) return;
        seen += 1;
        const says = node.attributes.some((a) => a.type === 'JSXSpreadAttribute' ? a.argument.name === 'props' : a.name.name === 'keyboardShouldPersistTaps');
        if (!says) deaf.push(name);
      },
    });
  }
  assert.ok(seen > 40);
  assert.deepEqual([...new Set(deaf)], ['src/components/KitchenDisplay.js'], 'only the kitchen TV has nothing to type in');
});

// A field needs to stay above the keyboard; Screen, BottomSheet and FieldScroll see to that.
test('a panel that scrolls and holds fields uses FieldScroll', () => {
  const bare = [];
  for (const { name, tree } of files) {
    traverse(tree, {
      JSXElement(at) {
        if (at.node.openingElement.name.name !== 'ScrollView') return;
        at.traverse({
          JSXOpeningElement({ node }) {
            if (/^(TextField|TextInput|DeskField|SheetField|TypingField)$/.test(node.name.name ?? '')) bare.push(`${name}:${node.loc.start.line}  ${node.name.name}`);
          },
        });
      },
    });
  }
  assert.deepEqual(bare, []);
});

// lib/shown.js: without it, every change in the restaurant draws the hidden pages too.
test('pages behind the one in front rest', () => {
  const awake = [];
  let navigators = 0;
  for (const { name, tree } of files.filter((f) => /^app\/\((waiter|chef|manager|setup)\)\/.*_layout\.js$/.test(f.name))) {
    traverse(tree, {
      JSXOpeningElement({ node }) {
        if (!/^(Stack|Tabs)$/.test(node.name.name ?? '')) return;
        navigators += 1;
        if (!node.attributes.some((a) => a.name?.name === 'screenLayout')) awake.push(`${name}:${node.loc.start.line}  ${node.name.name}`);
      },
    });
  }
  assert.deepEqual(awake, []);
  assert.ok(navigators >= 10);
});

test('colours of words, grounds and lines come from the theme', () => {
  const fixed = [];
  for (const { name, tree } of files.filter((f) => !f.name.startsWith('src/theme/'))) {
    traverse(tree, {
      ObjectProperty({ node }) {
        if (/^(color|backgroundColor|border\w*Color|tintColor)$/.test(node.key.name ?? '') && node.value.type === 'StringLiteral' && /^(#|rgb|hsl)/.test(node.value.value)) fixed.push(`${name}:${node.loc.start.line}  ${node.value.value}`);
      },
      JSXAttribute({ node }) {
        if (/^(color|fill|stroke)$/.test(node.name.name) && node.value?.type === 'StringLiteral' && /^(#|rgb|hsl)/.test(node.value.value)) fixed.push(`${name}:${node.loc.start.line}  ${node.value.value}`);
      },
    });
  }
  assert.deepEqual(fixed, []);
});
