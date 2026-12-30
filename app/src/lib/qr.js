// A QR code (ISO/IEC 18004) for a short text such as a UPI link: rows of true (dark) and false. Bytes,
// error correction level M (it still reads with 15% of it covered, so a small logo may stand in the
// middle), sizes 1 to 12: up to 287 letters.
// (test/qr.test.mjs reads codes of every size back with a decoder of its own.)

// Check words in each block, and how many blocks, for sizes 1 to 12 at level M.
const CHECKS = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8];

// How many squares of a size carry the message and its check words.
function room(size) {
  let squares = (16 * size + 128) * size + 64;
  if (size >= 2) {
    const marks = Math.floor(size / 7) + 2;
    squares -= (25 * marks - 10) * marks - 55;
    if (size >= 7) squares -= 36;
  }
  return squares;
}
const words = (size) => Math.floor(room(size) / 8);
const messageWords = (size) => words(size) - CHECKS[size - 1] * BLOCKS[size - 1];

// Multiplying in the field of 256 numbers the check words are worked out in.
function times(a, b) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((b >>> i) & 1) * a;
  }
  return z;
}

// The Reed-Solomon check words of one block.
function checkWords(block, count) {
  const divisor = [...Array(count - 1).fill(0), 1];
  let root = 1;
  for (let i = 0; i < count; i += 1) {
    for (let j = 0; j < count; j += 1) divisor[j] = times(divisor[j], root) ^ (divisor[j + 1] ?? 0);
    root = times(root, 2);
  }
  const rest = Array(count).fill(0);
  for (const word of block) {
    const factor = word ^ rest.shift();
    rest.push(0);
    for (let i = 0; i < count; i += 1) rest[i] ^= times(divisor[i], factor);
  }
  return rest;
}

const utf8 = (text) => (encodeURIComponent(text).match(/%..|[^%]/g) ?? []).map((c) => (c.length > 1 ? parseInt(c.slice(1), 16) : c.charCodeAt(0)));

// The message as words: its kind, its length, its bytes, filled up to what the size holds.
function message(bytes, size) {
  const bits = [];
  const put = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  put(4, 4);
  put(bytes.length, size < 10 ? 8 : 16);
  for (const byte of bytes) put(byte, 8);
  const space = messageWords(size) * 8;
  put(0, Math.min(4, space - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < space; pad ^= 0xec ^ 0x11) put(pad, 8);
  const out = [];
  for (let i = 0; i < bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  return out;
}

// The words in the order they are drawn: the blocks take turns, then their check words do.
function inTurns(data, size) {
  const count = BLOCKS[size - 1];
  const checks = CHECKS[size - 1];
  const long = data.length % count; // so many blocks, the last ones, hold one word more
  const each = Math.floor(data.length / count);
  const blocks = [];
  for (let b = 0, at = 0; b < count; b += 1) {
    const length = each + (b >= count - long ? 1 : 0);
    const block = data.slice(at, at + length);
    blocks.push({ block, checks: checkWords(block, checks) });
    at += length;
  }
  const out = [];
  for (let i = 0; i <= each; i += 1) for (const b of blocks) if (i < b.block.length) out.push(b.block[i]);
  for (let i = 0; i < checks; i += 1) for (const b of blocks) out.push(b.checks[i]);
  return out;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// How hard a pattern is to read: long runs, blocks of four, shapes like a corner mark, too much of one colour.
function harm(grid) {
  const side = grid.length;
  let sum = 0;
  let dark = 0;
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]))];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= side; i += 1) {
      if (i < side && line[i] === line[i - 1]) run += 1;
      else {
        if (run >= 5) sum += run - 2;
        run = 1;
      }
    }
    const text = line.map((on) => (on ? '1' : '0')).join('');
    for (const shape of ['10111010000', '00001011101']) for (let i = text.indexOf(shape); i >= 0; i = text.indexOf(shape, i + 1)) sum += 40;
  }
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      if (grid[y][x]) dark += 1;
      if (x && y && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y - 1][x - 1]) sum += 3;
    }
  }
  return sum + Math.floor(Math.abs((dark * 100) / (side * side) - 50) / 5) * 10;
}

//   least  the smallest size it may be: 5 where a logo covers the middle, a smaller code could not mend that
export function qrCode(text, least = 1) {
  const bytes = utf8(text);
  let size = least;
  while (size <= 12 && messageWords(size) * 8 < 4 + (size < 10 ? 8 : 16) + bytes.length * 8) size += 1;
  if (size > 12) throw new Error('Too long for a QR code');
  const side = size * 4 + 17;
  const grid = Array.from({ length: side }, () => Array(side).fill(false));
  const fixed = grid.map((row) => [...row]); // the marks every code has: no message goes there
  const set = (x, y, on) => {
    if (x < 0 || y < 0 || x >= side || y >= side) return;
    grid[y][x] = !!on;
    fixed[y][x] = true;
  };

  for (let i = 0; i < side; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [side - 4, 3], [3, side - 4]]) {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, ring !== 2 && ring !== 4);
      }
    }
  }
  // The small squares in between, but not where the corner marks are.
  const marks = size > 1 ? Math.floor(size / 7) + 2 : 0;
  const step = marks > 1 ? Math.ceil((side - 13) / (marks * 2 - 2)) * 2 : 0;
  const places = Array.from({ length: marks }, (_, i) => (i === 0 ? 6 : side - 7 - (marks - 1 - i) * step));
  places.forEach((cy, i) => {
    places.forEach((cx, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === marks - 1) || (i === marks - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    });
  });
  // Which mask it wears, written twice, and from size 7 on the size itself.
  const label = (mask) => {
    let rest = mask;
    for (let i = 0; i < 10; i += 1) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const bits = ((mask << 10) | rest) ^ 0x5412;
    const bit = (i) => (bits >>> i) & 1;
    for (let i = 0; i < 15; i += 1) {
      const at = i < 6 ? i : i < 8 ? i + 1 : side - 15 + i;
      set(8, at, bit(i));
      set(i < 8 ? side - 1 - i : i === 8 ? 7 : 14 - i, 8, bit(i));
    }
    set(8, side - 8, true);
  };
  label(0);
  if (size >= 7) {
    let rest = size;
    for (let i = 0; i < 12; i += 1) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const bits = (size << 12) | rest;
    for (let i = 0; i < 18; i += 1) {
      const a = side - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, (bits >>> i) & 1);
      set(b, a, (bits >>> i) & 1);
    }
  }

  // The words, two columns at a time from the right, up and down in turns.
  const data = inTurns(message(bytes, size), size);
  let at = 0;
  for (let right = side - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < side; v += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? side - 1 - v : v;
        if (fixed[y][x] || at >= data.length * 8) continue;
        grid[y][x] = ((data[at >>> 3] >>> (7 - (at & 7))) & 1) === 1;
        at += 1;
      }
    }
  }

  let best = null;
  MASKS.forEach((mask, i) => {
    label(i);
    const worn = grid.map((row, y) => row.map((on, x) => (fixed[y][x] ? on : on !== mask(x, y))));
    const score = harm(worn);
    if (!best || score < best.score) best = { score, worn };
  });
  return best.worn;
}

// What a guest's payment app reads from the code: who is paid, how much, and for which bill.
//   the UPI linking specification: pa who, pn their name, am how much, cu the currency, tn for what
export function upiLink({ id, name, amount, note }) {
  const part = (key, value) => (value ? `&${key}=${encodeURIComponent(value)}` : '');
  return `upi://pay?pa=${encodeURIComponent(id).replace(/%40/g, '@')}${part('pn', Array.from(name ?? '').slice(0, 40).join(''))}&am=${Number(amount).toFixed(2)}&cu=INR${part('tn', note)}`;
}
