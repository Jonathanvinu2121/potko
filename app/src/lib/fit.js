// Keeps long words (a car number, a name) in one piece where there is little room.
//   words  the text: its longest word decides
//   room   how wide the place for it is, in px
//   sizes  the sizes it may have, the largest first
//   px     size => its height in px, with the person's font setting
// Hands back the first size that fits, else the smallest.
export function fitSize(words, room, sizes, px) {
  const longest = Math.max(1, ...String(words ?? '').split(/\s+/).map((word) => word.length));
  return sizes.find((size) => longest * px(size) * 0.62 <= room) ?? sizes[sizes.length - 1];
}
