// Validator Boost-X 20261228 — fresh-written from spec.
// Reads POSTS.json + POST_TEXTS.md (as data only) and validates:
//  - 4 URLs https://x.com/Arifegy2/status/<id>, unique, ascending
//  - 4 quote texts containing make.fun + @makefunai,
//    with the play code as the last word
//  - X weighted length <= 280 per text
//  - distinct target pool entries
// Prints PASS/FAIL per check plus a summary; exits nonzero on any failure.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const EXPECTED_PLAY_CODE = "makefun-vinyl-gorilla-spindle";

let passed = 0;
let failed = 0;

function check(name, ok, detail = "") {
  if (ok) {
    passed++;
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
  return ok;
}

// X (twitter-text) weighted length: URLs count as 23; code points in
// weight-1 ranges count 1, everything else counts 2.
function weightedLength(text) {
  const urlRe = /https?:\/\/\S+/g;
  let length = 0;
  let lastIndex = 0;
  for (const match of text.matchAll(urlRe)) {
    length += weightedPlain(text.slice(lastIndex, match.index));
    length += 23;
    lastIndex = match.index + match[0].length;
  }
  length += weightedPlain(text.slice(lastIndex));
  return length;
}

function weightedPlain(s) {
  let n = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    const weight1 =
      cp <= 4351 ||
      (cp >= 8192 && cp <= 8205) ||
      (cp >= 8208 && cp <= 8223) ||
      (cp >= 8242 && cp <= 8247);
    n += weight1 ? 1 : 2;
  }
  return n;
}

// --- POSTS.json ---
let posts = [];
try {
  const parsed = JSON.parse(readFileSync(join(here, "POSTS.json"), "utf8"));
  posts = Array.isArray(parsed.posts) ? parsed.posts : [];
  check("POSTS.json parses with a posts array", Array.isArray(parsed.posts));
} catch (err) {
  check("POSTS.json parses with a posts array", false, String(err.message || err));
}

check("exactly 4 post URLs", posts.length === 4, `found ${posts.length}`);

const postRe = /^https:\/\/x\.com\/Arifegy2\/status\/(\d+)$/;
const ids = [];
posts.forEach((url, i) => {
  const m = typeof url === "string" ? url.match(postRe) : null;
  check(`post ${i + 1} URL format https://x.com/Arifegy2/status/<id>`, !!m, String(url));
  if (m) ids.push(BigInt(m[1]));
});

check(
  "post URLs unique",
  new Set(posts).size === posts.length && posts.length > 0,
  `${new Set(posts).size} unique of ${posts.length}`,
);

let ascending = ids.length === posts.length && ids.length > 0;
for (let i = 1; i < ids.length; i++) {
  if (ids[i] <= ids[i - 1]) ascending = false;
}
check("post status IDs strictly ascending", ascending, ids.map(String).join(" < "));

// --- POST_TEXTS.md ---
let md = "";
try {
  md = readFileSync(join(here, "POST_TEXTS.md"), "utf8");
  check("POST_TEXTS.md readable", md.length > 0, `${md.length} chars`);
} catch (err) {
  check("POST_TEXTS.md readable", false, String(err.message || err));
}

const playCodeMatch = md.match(/Play code\s+(\S+?)\./);
const playCode = playCodeMatch ? playCodeMatch[1] : "";
check(
  "play code declared in POST_TEXTS.md",
  playCode === EXPECTED_PLAY_CODE,
  playCode || "(not found)",
);

// Entries look like:
//   1. Quote https://x.com/makefunai/status/<id> (...)
//      "quote text"
const entryRe =
  /^\d+\.\s+Quote\s+(https:\/\/x\.com\/makefunai\/status\/\d+)\b[^\n]*\n\s*"([^"]+)"/gm;
const entries = [...md.matchAll(entryRe)].map((m) => ({
  target: m[1],
  text: m[2],
}));

check("exactly 4 quote entries", entries.length === 4, `found ${entries.length}`);

const targets = entries.map((e) => e.target);
check(
  "target pool entries all distinct",
  targets.length > 0 && new Set(targets).size === targets.length,
  `${new Set(targets).size} unique of ${targets.length}`,
);

// Tightening: quote texts must not repeat each other, and the play code
// must appear exactly once in each text (not just as the last word).
const quoteTexts = entries.map((e) => e.text.trim());
const playCodeCounts = quoteTexts.map(
  (t) => t.split(EXPECTED_PLAY_CODE).length - 1,
);
check(
  "quote texts unique and play code exactly once per text",
  quoteTexts.length > 0 &&
    new Set(quoteTexts).size === quoteTexts.length &&
    playCodeCounts.every((n) => n === 1),
  `${new Set(quoteTexts).size} unique of ${quoteTexts.length} texts; play code counts ${playCodeCounts.join(",")}`,
);

entries.forEach((entry, i) => {
  const label = `quote ${i + 1}`;
  check(`${label} contains make.fun`, entry.text.includes("make.fun"));
  check(`${label} contains @makefunai`, entry.text.includes("@makefunai"));
  const words = entry.text.trim().split(/\s+/);
  const lastWord = words[words.length - 1] || "";
  check(
    `${label} play code is last word`,
    lastWord === EXPECTED_PLAY_CODE,
    `last word: ${lastWord}`,
  );
  const len = weightedLength(entry.text);
  check(`${label} X weighted length <= 280`, len <= 280, `weighted length ${len}`);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed, ${passed + failed} total`);
process.exit(failed === 0 ? 0 : 1);
