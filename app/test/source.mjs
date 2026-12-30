// The app's source as the tests over all of it read it: every file with its syntax tree. (Babel's reader
// comes with Expo.)
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { parse } = require('@babel/parser');
export const traverse = require('@babel/traverse').default;

export const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export const filesUnder = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name.endsWith('.js'))
    .map((f) => path.join(f.parentPath, f.name));

// [{ name: 'src/lib/format.js', text, tree }]
export const sources = () =>
  [...filesUnder(path.join(APP, 'app')), ...filesUnder(path.join(APP, 'src'))].map((file) => {
    const text = readFileSync(file, 'utf8');
    return { name: path.relative(APP, file).replace(/\\/g, '/'), text, tree: parse(text, { sourceType: 'module', plugins: ['jsx'] }) };
  });

// The texts an expression can come to, with * for each part that is only known while the app runs:
// `/orders/${id}` is /orders/*, and a choice between two gives both.
export function textsOf(node) {
  if (!node) return [];
  if (node.type === 'StringLiteral') return [node.value];
  if (node.type === 'TemplateLiteral') return [node.quasis.map((q, i) => q.value.cooked + (i < node.expressions.length ? '*' : '')).join('')];
  if (node.type === 'ConditionalExpression') return [...textsOf(node.consequent), ...textsOf(node.alternate)];
  if (node.type === 'LogicalExpression') return [...textsOf(node.left), ...textsOf(node.right)];
  if (node.type === 'BinaryExpression' && node.operator === '+') return textsOf(node.left).flatMap((a) => (textsOf(node.right).length ? textsOf(node.right) : ['*']).map((b) => a + b));
  if (node.type === 'JSXExpressionContainer') return textsOf(node.expression);
  if (node.type === 'ArrowFunctionExpression') return textsOf(node.body);
  return [];
}
