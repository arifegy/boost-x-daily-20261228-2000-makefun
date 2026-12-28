// Validator Boost-X 20261228
// Checks POSTS.json (4 quote-post URLs from @Arifegy2) against
// POST_TEXTS.md (4 quote texts + 4 @makefunai target URLs).
// Prints PASS/FAIL per check and an "N/N PASS" summary.
// Exit 0 when every check passes, exit 1 otherwise.

import * as fs from "fs";
import * as path from "path";

const PLAY_CODE: string = "makefun-vinyl-gorilla-spindle";
const TARGET_FLOOR: bigint = 2134386836470653401n;
const MAX_WEIGHTED_LENGTH: number = 280;

const baseDir: string = path.dirname(path.resolve(process.argv[1]));

let passed: number = 0;
let total: number = 0;

function check(name: string, ok: boolean, detail: string = ""): void {
  total += 1;
  if (ok) {
    passed += 1;
  }
  const suffix: string = detail ? " (" + detail + ")" : "";
  console.log((ok ? "PASS" : "FAIL") + " " + name + suffix);
}

// X weighted length: URLs count as 23; code points outside the
// weight-1 ranges (0-4351, 8192-8205, 8208-8223, 8242-8247),
// which include CJK and emoji, count as 2; everything else 1.
function weightedLength(text: string): number {
  const urlPattern: RegExp = /https?:\/\/\S+/g;
  let length: number = 0;
  let lastIndex: number = 0;
  let match: RegExpExecArray | null;
  const countPlain = (segment: string): number => {
    let n: number = 0;
    for (const ch of segment) {
      const cp: number = ch.codePointAt(0) as number;
      const weightOne: boolean =
        cp <= 4351 ||
        (cp >= 8192 && cp <= 8205) ||
        (cp >= 8208 && cp <= 8223) ||
        (cp >= 8242 && cp <= 8247);
      n += weightOne ? 1 : 2;
    }
    return n;
  };
  while ((match = urlPattern.exec(text)) !== null) {
    length += countPlain(text.slice(lastIndex, match.index));
    length += 23;
    lastIndex = match.index + match[0].length;
  }
  length += countPlain(text.slice(lastIndex));
  return length;
}

// --- Read POSTS.json -------------------------------------------------------

const postsRaw: string = fs.readFileSync(path.join(baseDir, "POSTS.json"), "utf8");
const postsParsed: unknown = JSON.parse(postsRaw);
let postUrls: string[] = [];
if (Array.isArray(postsParsed)) {
  postUrls = postsParsed as string[];
} else if (
  postsParsed !== null &&
  typeof postsParsed === "object" &&
  Array.isArray((postsParsed as { posts?: unknown }).posts)
) {
  postUrls = (postsParsed as { posts: string[] }).posts;
}

check("POSTS.json has 0 (skeleton) or 4 URLs", postUrls.length === 0 || postUrls.length === 4, "found " + postUrls.length);

const quotePattern: RegExp = /^https:\/\/x\.com\/Arifegy2\/status\/(\d+)$/;
const quoteIds: bigint[] = [];
postUrls.forEach((url: string, i: number): void => {
  const m: RegExpMatchArray | null = url.match(quotePattern);
  check(
    "quote URL " + (i + 1) + " format https://x.com/Arifegy2/status/<id>",
    m !== null,
    url
  );
  if (m !== null) {
    quoteIds.push(BigInt(m[1]));
  }
});

check(
  "quote URLs are unique",
  new Set(postUrls).size === postUrls.length &&
    new Set(quoteIds.map((id: bigint): string => id.toString())).size === quoteIds.length
);

let strictlyIncreasing: boolean = quoteIds.length === postUrls.length;
for (let i: number = 1; i < quoteIds.length; i += 1) {
  if (quoteIds[i] <= quoteIds[i - 1]) {
    strictlyIncreasing = false;
  }
}
check("quote IDs strictly increasing", strictlyIncreasing);

// --- Read POST_TEXTS.md ----------------------------------------------------

const textsRaw: string = fs.readFileSync(path.join(baseDir, "POST_TEXTS.md"), "utf8");

const quoteTexts: string[] = [];
const textPattern: RegExp = /"([^"]+)"/g;
let textMatch: RegExpExecArray | null;
while ((textMatch = textPattern.exec(textsRaw)) !== null) {
  quoteTexts.push(textMatch[1]);
}
check("POST_TEXTS.md has exactly 4 quoted texts", quoteTexts.length === 4, "found " + quoteTexts.length);

const targetIds: bigint[] = [];
const targetPattern: RegExp = /https:\/\/x\.com\/makefunai\/status\/(\d+)/g;
let targetMatch: RegExpExecArray | null;
while ((targetMatch = targetPattern.exec(textsRaw)) !== null) {
  targetIds.push(BigInt(targetMatch[1]));
}
check(
  "POST_TEXTS.md has exactly 4 @makefunai target URLs",
  targetIds.length === 4,
  "found " + targetIds.length
);

// --- Per-text checks -------------------------------------------------------

quoteTexts.forEach((text: string, i: number): void => {
  const label: string = "text " + (i + 1);
  check(label + ' contains "make.fun"', text.includes("make.fun"));
  check(label + ' contains "@makefunai"', text.includes("@makefunai"));
  const words: string[] = text.trim().split(/\s+/);
  const lastWord: string = words.length > 0 ? words[words.length - 1] : "";
  check(label + " last word is play code " + PLAY_CODE, lastWord === PLAY_CODE, "last=" + lastWord);
  const len: number = weightedLength(text);
  check(
    label + " weighted length <= " + MAX_WEIGHTED_LENGTH,
    len <= MAX_WEIGHTED_LENGTH,
    "weighted=" + len
  );
  const playCodeCount: number = text.split(PLAY_CODE).length - 1;
  check(
    label + " contains play code " + PLAY_CODE + " exactly once",
    playCodeCount === 1,
    "count=" + playCodeCount
  );
});

check(
  "quote texts are unique",
  new Set(quoteTexts).size === quoteTexts.length,
  "unique=" + new Set(quoteTexts).size + "/" + quoteTexts.length
);

// --- Chronology: each quote must postdate its paired target ----------------

const pairCount: number = Math.min(quoteIds.length, targetIds.length);
for (let i: number = 0; i < pairCount; i += 1) {
  check(
    "quote " + (i + 1) + " ID > target " + (i + 1) + " ID",
    quoteIds[i] > targetIds[i],
    quoteIds[i].toString() + " > " + targetIds[i].toString()
  );
}

// --- Target uniqueness and floor -------------------------------------------

check(
  "target IDs are unique",
  new Set(targetIds.map((id: bigint): string => id.toString())).size === targetIds.length
);

targetIds.forEach((id: bigint, i: number): void => {
  check(
    "target " + (i + 1) + " ID above floor " + TARGET_FLOOR.toString(),
    id > TARGET_FLOOR,
    id.toString()
  );
});

// --- Copy POSTS.json to output dir when requested ---------------------------

const outputDir: string | undefined = process.env.MAKEFUN_OUTPUT_DIR;
if (outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  fs.copyFileSync(path.join(baseDir, "POSTS.json"), path.join(outputDir, "POSTS.json"));
  check("POSTS.json copied to MAKEFUN_OUTPUT_DIR", fs.existsSync(path.join(outputDir, "POSTS.json")));
}

// --- Summary ---------------------------------------------------------------

console.log(passed + "/" + total + " PASS");
process.exit(passed === total ? 0 : 1);
