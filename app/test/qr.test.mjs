// The QR code a guest pays with: every code is read back by a decoder written here from the standard
// (ISO/IEC 18004), so a fault in lib/qr.js cannot hide behind the same fault in its test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { qrCode, upiLink } from '../src/lib/qr.js';

// The eight patterns laid over a code, by row and column.
const MASKS = [
  (i, j) => (i + j) % 2 === 0,
  (i) => i % 2 === 0,
  (i, j) => j % 3 === 0,
  (i, j) => (i + j) % 3 === 0,
  (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0,
  (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0,
  (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0,
  (i, j) => (((i + j) % 2) + ((i * j) % 3)) % 2 === 0,
];
// For each size, at error correction level M: [blocks, message words in each], then the check words of a block.
const BLOCKS = {
  1: [[[1, 16]], 10],
  2: [[[1, 28]], 16],
  3: [[[1, 44]], 26],
  4: [[[2, 32]], 18],
  5: [[[2, 43]], 24],
  6: [[[4, 27]], 16],
  7: [[[4, 31]], 18],
  8: [[[2, 38], [2, 39]], 22],
  9: [[[3, 36], [2, 37]], 22],
  10: [[[4, 43], [1, 44]], 26],
  11: [[[1, 50], [4, 51]], 30],
  12: [[[6, 36], [2, 37]], 22],
};
// Where the small square marks stand.
const MARKS = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50], 11: [6, 30, 54], 12: [6, 32, 58] };

// Multiplying in the field of 256 numbers, by logarithms.
const EXP = [];
const LOG = [];
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  LOG[x] = i;
  x = x * 2 > 255 ? (x * 2) ^ 0x11d : x * 2;
}
const times = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

//   covered(row, column)  squares a logo lies over
// Gives { text, size, intact, hurt, mends }: hurt is the most words a logo spoils in one block, mends how
// many the block can put right.
function read(grid, covered = () => false) {
  const side = grid.length;
  const size = (side - 17) / 4;
  let label = 0;
  for (let i = 0; i < 15; i += 1) label |= (grid[i < 6 ? i : i < 8 ? i + 1 : side - 15 + i][8] ? 1 : 0) << i;
  label ^= 0x5412;
  assert.equal(label >> 13, 0, 'level M');
  const mask = MASKS[(label >> 10) & 7];
  const fixed = (r, c) => {
    if ((r < 9 && c < 9) || (r < 9 && c >= side - 8) || (r >= side - 8 && c < 9) || r === 6 || c === 6) return true;
    if (size >= 7 && ((r < 6 && c >= side - 11) || (c < 6 && r >= side - 11))) return true;
    const at = MARKS[size];
    const last = at.length - 1;
    const inCorner = (i, j) => (i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0);
    return at.some((y, i) => at.some((x, j) => !inCorner(i, j) && Math.abs(r - y) <= 2 && Math.abs(c - x) <= 2));
  };

  // The words, in the zigzag they are written in from the bottom right.
  const words = [];
  const spoiled = [];
  let bits = '';
  let bad = false;
  let up = true;
  for (let c = side - 1; c > 0; c -= 2) {
    if (c === 6) c -= 1;
    for (let k = 0; k < side; k += 1) {
      const r = up ? side - 1 - k : k;
      for (const x of [c, c - 1]) {
        if (fixed(r, x)) continue;
        bits += grid[r][x] !== mask(r, x) ? '1' : '0';
        bad ||= covered(r, x);
        if (bits.length < 8) continue;
        words.push(parseInt(bits, 2));
        spoiled.push(bad);
        bits = '';
        bad = false;
      }
    }
    up = !up;
  }

  // They are dealt out to the blocks in turn: first the message, then the check words.
  const [groups, checks] = BLOCKS[size];
  const lengths = groups.flatMap(([count, length]) => Array(count).fill(length));
  const blocks = lengths.map(() => []);
  const hurt = lengths.map(() => 0);
  let at = 0;
  const deal = (b) => {
    blocks[b].push(words[at]);
    if (spoiled[at]) hurt[b] += 1;
    at += 1;
  };
  for (let i = 0; i < Math.max(...lengths); i += 1) lengths.forEach((length, b) => i < length && deal(b));
  for (let i = 0; i < checks; i += 1) lengths.forEach((_, b) => deal(b));
  const intact = blocks.every((block) => Array.from({ length: checks }, (_, i) => block.reduce((sum, word) => times(sum, EXP[i]) ^ word, 0)).every((sum) => sum === 0));

  const stream = blocks.flatMap((block, b) => block.slice(0, lengths[b])).map((word) => word.toString(2).padStart(8, '0')).join('');
  assert.equal(stream.slice(0, 4), '0100', 'written as bytes');
  const long = size < 10 ? 8 : 16;
  const count = parseInt(stream.slice(4, 4 + long), 2);
  const bytes = Array.from({ length: count }, (_, i) => parseInt(stream.substr(4 + long + i * 8, 8), 2));
  return { text: Buffer.from(bytes).toString('utf8'), size, intact, hurt: Math.max(...hurt), mends: Math.floor(checks / 2) };
}

const letters = (n) => Array.from({ length: n }, (_, i) => String.fromCharCode(33 + ((i * 7 + n) % 90))).join('');

test('codes of every length are read back letter by letter', () => {
  const sizes = new Set();
  for (let n = 1; n <= 287; n += 3) {
    const back = read(qrCode(letters(n)));
    assert.equal(back.text, letters(n));
    assert.ok(back.intact, `the check words of ${n} letters`);
    sizes.add(back.size);
  }
  assert.equal(sizes.size, 12);
});

test('names with accents, Hindi letters and signs are read back too', () => {
  const text = upiLink({ id: 'spicehub@okaxis', name: 'Café “स्वाद” & Sons', amount: 861.5, note: 'Bill 1010' });
  assert.equal(read(qrCode(text)).text, text);
});

test('the logo in the middle never hides more than the code can mend', () => {
  for (let n = 1; n <= 287; n += 13) {
    const grid = qrCode(letters(n), 5);
    // 40 of the 176 units the code is drawn in, with one square of white round it (components/QrCode.js).
    const half = ((40 / 176) * (grid.length + 2)) / 2 + 0.5;
    const middle = grid.length / 2;
    const { hurt, mends, size } = read(grid, (r, c) => Math.abs(r + 0.5 - middle) < half && Math.abs(c + 0.5 - middle) < half);
    assert.ok(hurt <= mends, `size ${size}: ${hurt} words spoiled, ${mends} can be mended`);
  }
});

test('a text that does not fit is refused, not cut', () => {
  assert.throws(() => qrCode(letters(288)), /Too long/);
});

test('the UPI link carries who is paid, the exact amount and the bill', () => {
  assert.equal(upiLink({ id: 'spicehub@okaxis', name: 'Spice Hub', amount: 861, note: 'Bill 1010' }), 'upi://pay?pa=spicehub@okaxis&pn=Spice%20Hub&am=861.00&cu=INR&tn=Bill%201010');
  assert.equal(upiLink({ id: 'a@b', amount: 0.1 + 0.2 }), 'upi://pay?pa=a@b&am=0.30&cu=INR');
});
