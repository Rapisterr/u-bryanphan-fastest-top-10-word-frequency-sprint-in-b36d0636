# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Rapisterr/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/Rapisterr/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the make.fun bounty [Fastest Top-10 Word Frequency Sprint in Node](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636): given a text of lowercase words separated by whitespace, write the ten most frequent words with their counts, ties broken lexicographically. Among entries that pass every hidden test, the least CPU time wins.

## How it works

`main.ts` makes a single pass over the input bytes and never builds a string for a word it counts:

- Words up to 12 letters are packed into two 30-bit integers (5 bits per letter, left-aligned in 6-letter halves). The integer pair is the word's identity, and comparing pairs compares the words lexicographically, which makes both counting and tie-breaking allocation-free.
- Longer words carry a 32-bit hash seeded from their first 12 letters, and a hash match is always confirmed by comparing the full word bytes, so crafted hash collisions can never merge two different words.
- Counts live in a custom open-addressing hash table over one `Int32Array`; the best ten are selected in one scan over the distinct words, most candidates rejected by a single count comparison against the current tenth place.
- Only the final ten words are materialized as strings for the output.

## Run

The program reads the only `.in` file in `/input` (or `$MAKEFUN_INPUT_DIR`) and writes the matching `.out` file to `/output` (or `$MAKEFUN_OUTPUT_DIR`):

```sh
node main.ts
```

Node.js 22 or later, standard library only, no network.
