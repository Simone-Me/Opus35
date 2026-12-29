// Lists texts used in the app that a language file does not translate, and
// translations with a missing {value} or <tag>.
import { readdirSync, readFileSync } from "node:fs";

const src = new URL("../src/", import.meta.url);
const LANGUAGES = ["fr", "it", "es"];
const TEXT = `("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*')`;
const CALL = new RegExp(`\\b(?:t|tRich|msg|new Error)\\(\\s*${TEXT}`, "g");
// Texts chosen inside a call: t(isOpen ? "Close" : "Open"), t(name || "None").
const CHOICE = new RegExp(`(?:\\?|:|\\|\\|)\\s*${TEXT}`, "g");

function readCall(code, start) {
  let depth = 1;
  let end = start;

  while (depth > 0 && end < code.length) {
    depth += { "(": 1, ")": -1 }[code[end]] || 0;
    end += 1;
  }

  return code.slice(start, end);
}

const used = new Set();

function use(text) {
  used.add(text.slice(1, -1).replace(/\\(["'\\])/g, "$1"));
}

for (const file of readdirSync(src, { recursive: true })) {
  if (!/\.jsx?$/.test(file)) {
    continue;
  }

  const code = readFileSync(new URL(file, src), "utf8");

  for (const match of code.matchAll(CALL)) {
    use(match[1]);
  }

  for (const match of code.matchAll(/\bt(?:Rich)?\((?!\s*["'])/g)) {
    const call = readCall(code, match.index + match[0].length);
    const [first] = call.split(/,\s*\{/);

    for (const choice of first.matchAll(CHOICE)) {
      use(choice[1]);
    }
  }
}

const marks = (text) =>
  (text.match(/\{\w+\}|<\/?\w+>/g) || []).sort().join(" ");
let problems = 0;

for (const language of LANGUAGES) {
  const dictionary = JSON.parse(
    readFileSync(new URL(`locales/${language}.json`, src), "utf8"),
  );

  for (const text of new Set([...used, ...Object.keys(dictionary)])) {
    const problem = !(text in dictionary)
      ? "missing"
      : marks(text) !== marks(dictionary[text])
        ? "different values or tags"
        : null;

    if (problem) {
      problems += 1;
      console.log(`${language}: ${problem}: ${text}`);
    }
  }
}

console.log(`${used.size} texts, ${LANGUAGES.length} languages, ${problems} problems.`);
process.exitCode = problems > 0 ? 1 : 0;
