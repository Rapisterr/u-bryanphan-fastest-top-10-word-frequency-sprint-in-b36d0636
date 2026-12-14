// Fastest Top-10 Word Frequency Sprint in Node.
//
// One pass over the input bytes. Words of up to 12 letters are packed into
// two 30-bit integers (5 bits per letter, values 1..26, left-aligned in
// 6-letter halves), so a word's identity is the integer pair itself and
// comparing the pairs compares the words lexicographically. Longer words
// carry a 32-bit hash seeded from their first 12 letters and are always
// confirmed by comparing the full word bytes, so hash collisions (crafted
// or otherwise) can never merge two different words. Counting happens in
// a custom open-addressing table over typed arrays: no string is created
// for any word except the final ten.
const { readFileSync, writeFileSync, readdirSync } = require('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = readdirSync(inDir);
let inName = names[0];
for (let k = 0; k < names.length; k++) {
  if (names[k].endsWith('.in')) { inName = names[k]; break; }
}
const buf = readFileSync(inDir + '/' + inName);
const n = buf.length;

// Slot layout in one Int32Array, stride 4: [key1, key2, start, count].
// Short word (<= 12 letters): key1/key2 are the packed halves, both >= 0,
// key2 === 0 when the word fits in the first half. Long word: key1 is the
// hash, key2 is the packed second half with the sign bit set, so a long
// slot can never be mistaken for a short one. count === 0 marks empty.
// Sized from the input length so the table stays under ~70% load on
// prose-like text; it doubles and rehashes if distinct words ever pass
// 3/4 load, so no input can fill it.
let cap = 8192;
let shift = 19; // 32 - log2(cap), for multiplicative hashing
while (cap < n / 8 && cap < 262144) { cap <<= 1; shift--; }
let mask = cap - 1;
let tab = new Int32Array(cap << 2);
let distinct = new Int32Array(cap); // slot offsets, in first-seen order
let nd = 0;

let i = 0;
while (i < n) {
  let b = buf[i];
  if (((b - 97) >>> 0) >= 26) { i++; continue; } // whitespace
  const start = i;
  let p1 = 0;
  let p2 = 0;
  let h = 0;
  let len = 0;
  do { p1 = (p1 << 5) | (b - 96); i++; len++; if (i >= n) break; b = buf[i]; }
  while (len < 6 && ((b - 97) >>> 0) < 26);
  if (len === 6) {
    if (i < n && ((b - 97) >>> 0) < 26) {
      do { p2 = (p2 << 5) | (b - 96); i++; len++; if (i >= n) break; b = buf[i]; }
      while (len < 12 && ((b - 97) >>> 0) < 26);
      if (len === 12 && i < n && ((b - 97) >>> 0) < 26) {
        h = (p1 ^ Math.imul(p2, 0x9e3779b1)) | 0;
        do { h = Math.imul(h ^ b, 16777619); i++; len++; if (i >= n) break; b = buf[i]; }
        while (((b - 97) >>> 0) < 26);
      } else if (len < 12) {
        p2 <<= (12 - len) * 5; // left-align the second half
      }
    }
  } else {
    p1 <<= (6 - len) * 5; // left-align the first half
  }

  let k1;
  let k2;
  if (len > 12) { k1 = h; k2 = p2 | -2147483648; } else { k1 = p1; k2 = p2; }

  let idx = Math.imul(k1 ^ k2, 0x9e3779b1) >>> shift;
  for (;;) {
    const o = idx << 2;
    const cnt = tab[o + 3];
    if (cnt === 0) {
      tab[o] = k1;
      tab[o + 1] = k2;
      tab[o + 2] = start;
      tab[o + 3] = 1;
      distinct[nd++] = o;
      if (nd > cap - (cap >> 2)) {
        // Past 3/4 load: double the table and rehash every distinct word.
        const oldTab = tab;
        const oldDistinct = distinct;
        const oldNd = nd;
        cap <<= 1;
        shift--;
        mask = cap - 1;
        tab = new Int32Array(cap << 2);
        distinct = new Int32Array(cap);
        nd = 0;
        for (let d = 0; d < oldNd; d++) {
          const oo = oldDistinct[d];
          const a1 = oldTab[oo];
          const a2 = oldTab[oo + 1];
          let j = Math.imul(a1 ^ a2, 0x9e3779b1) >>> shift;
          while (tab[(j << 2) + 3] !== 0) j = (j + 1) & mask;
          const no = j << 2;
          tab[no] = a1;
          tab[no + 1] = a2;
          tab[no + 2] = oldTab[oo + 2];
          tab[no + 3] = oldTab[oo + 3];
          distinct[nd++] = no;
        }
      }
      break;
    }
    if (tab[o] === k1 && tab[o + 1] === k2) {
      if (len <= 12) { tab[o + 3] = cnt + 1; break; }
      // Long word: the hash only narrows the search; identity is the
      // full byte comparison, including that the stored word ends here.
      const s2 = tab[o + 2];
      let eq = true;
      for (let k = 0; k < len; k++) {
        if (buf[start + k] !== buf[s2 + k]) { eq = false; break; }
      }
      if (eq && (s2 + len >= n || ((buf[s2 + len] - 97) >>> 0) >= 26)) {
        tab[o + 3] = cnt + 1;
        break;
      }
    }
    idx = (idx + 1) & mask;
  }
  if (i < n) i++; // i sits on the separator that ended the word; skip it
}

// Length of the word stored in a slot. Short words decode from the packed
// fields (a field is nonzero exactly when a letter sits there); long words
// scan to their end. Only needed for output and for tie-breaks involving
// a long word, so it stays off the hot path.
function slotLen(o) {
  const k2 = tab[o + 1];
  if (k2 < 0) {
    let e = tab[o + 2];
    while (e < n && ((buf[e] - 97) >>> 0) < 26) e++;
    return e - tab[o + 2];
  }
  const p1 = tab[o];
  let l = (p1 & 31) ? 6 : (p1 & 992) ? 5 : (p1 & 31744) ? 4
    : (p1 & 1015808) ? 3 : (p1 & 32505856) ? 2 : 1;
  if (k2 !== 0) {
    l += (k2 & 31) ? 6 : (k2 & 992) ? 5 : (k2 & 31744) ? 4
      : (k2 & 1015808) ? 3 : (k2 & 32505856) ? 2 : 1;
  }
  return l;
}

// Lexicographic compare of the words in two slots (counts already equal).
// Packed halves compare as integers in word order; a long word falls back
// to comparing bytes.
function cmpSlots(o1, o2) {
  const a2 = tab[o1 + 1];
  const b2 = tab[o2 + 1];
  if (a2 >= 0 && b2 >= 0) {
    const d = tab[o1] - tab[o2];
    return d !== 0 ? d : a2 - b2;
  }
  const s1 = tab[o1 + 2];
  const s2 = tab[o2 + 2];
  const l1 = slotLen(o1);
  const l2 = slotLen(o2);
  const m = l1 < l2 ? l1 : l2;
  for (let k = 0; k < m; k++) {
    const d = buf[s1 + k] - buf[s2 + k];
    if (d !== 0) return d;
  }
  return l1 - l2;
}

// Keep the best ten: count descending, ties lexicographic ascending.
// Most candidates die on the count compare against the current tenth.
const top = [];
for (let di = 0; di < nd; di++) {
  const o = distinct[di];
  const c = tab[o + 3];
  if (top.length === 10) {
    const t = top[9];
    const tc = tab[t + 3];
    if (c < tc) continue;
    if (c === tc && cmpSlots(o, t) > 0) continue;
  }
  let j = top.length;
  while (j > 0) {
    const t = top[j - 1];
    const tc = tab[t + 3];
    if (tc > c || (tc === c && cmpSlots(o, t) > 0)) break;
    j--;
  }
  top.splice(j, 0, o);
  if (top.length > 10) top.pop();
}

let out = '';
for (let k = 0; k < top.length; k++) {
  const o = top[k];
  const s = tab[o + 2];
  out += buf.toString('latin1', s, s + slotLen(o)) + ' ' + tab[o + 3] + '\n';
}
writeFileSync(outDir + '/' + inName.slice(0, -3) + '.out', out);
