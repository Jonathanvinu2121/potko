// Lets Node read the app's own files, so that its rules are tested without a phone or a browser:
//   npm test        (in app/)
// The app is written for Metro: its imports leave out ".js", and some lead to parts that exist only on a
// device (React Native, Expo). The first get their ending here, the others an empty stand-in.
// Files with drawing in them (JSX) cannot be read this way: rules belong in src/lib. Nothing of this
// folder goes into the app.
import { existsSync, readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { fileURLToPath } from 'node:url';

if (!nodeModule.registerHooks) {
  console.error('The app\'s tests need Node 22.15 or newer.');
  process.exit(1);
}

const SRC = new URL('../src/', import.meta.url).href;
const ONLY_ON_A_DEVICE = /^(react-native|expo|@expo|@react-native)(\b|[-/])/;

// The names a file takes from a package: import X, { a, b as c } from 'package', or * as X.
function wanted(file, name) {
  const names = new Set();
  for (const [, clause, from] of readFileSync(file, 'utf8').matchAll(/^import\s+([^'"]+?)\s+from\s+['"]([^'"]+)['"]/gm)) {
    if (from !== name) continue;
    const braces = clause.match(/\{([^}]*)\}/)?.[1] ?? '';
    for (const part of braces.split(',')) if (part.trim()) names.add(part.trim().split(/\s+as\s+/)[0]);
  }
  return [...names];
}

const NOTHING = `
const nothing = new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : nothing),
  apply: () => nothing,
  construct: () => nothing,
});
const Platform = { OS: 'web', select: (choice) => choice.web ?? choice.default };
export default nothing;
`;

nodeModule.registerHooks({
  resolve(name, context, next) {
    const from = context.parentURL ?? '';
    if (!from.startsWith(SRC)) return next(name, context);
    if (name.startsWith('.')) {
      const at = new URL(name, from).href;
      return next([`${at}.js`, `${at}/index.js`].find((url) => existsSync(fileURLToPath(url))) ?? at, context);
    }
    if (!ONLY_ON_A_DEVICE.test(name)) return next(name, context);
    return { url: `stand-in:${name}?names=${wanted(fileURLToPath(from), name).join(',')}`, format: 'module', shortCircuit: true };
  },
  load(url, context, next) {
    if (url.startsWith('stand-in:')) {
      const names = url.split('?names=')[1].split(',').filter(Boolean);
      return { format: 'module', shortCircuit: true, source: `${NOTHING}${names.map((n) => (n === 'Platform' ? 'export { Platform };' : `export { nothing as ${n} };`)).join('\n')}` };
    }
    return next(url, url.startsWith(SRC) ? { ...context, format: 'module' } : context);
  },
});
