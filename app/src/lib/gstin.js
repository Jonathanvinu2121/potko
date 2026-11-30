// A GSTIN as the government writes it: state code, PAN, entity number, Z, and a check character
// worked out from the first 14 (the same rule the server applies before printing it on bills).
const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function validGstin(value) {
  const gstin = String(value || '').replace(/\s+/g, '').toUpperCase();
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = CHARS.indexOf(gstin[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36] === gstin[14];
}
