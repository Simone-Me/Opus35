// Builds data/work-dates.json: { "<openopus work id>": year }.
// OpenOpus has no dates, so they come from two sources:
//   - reports of propose-wikipedia-work-dates.mjs, kept only when they pass
//     checks much stricter than the report's own "high" confidence;
//   - Wikidata, matched by catalogue number or exact title.
// A work is left out when the two sources disagree.
//
// Usage: node scripts/build-work-dates.mjs <report.json> [more reports...]
import { mkdir, readFile, writeFile } from "node:fs/promises";

const OUTPUT_PATH = "data/work-dates.json";
const MAX_DISAGREEMENT = 3;
const REQUEST_HEADERS = { "User-Agent": "generic-client/1.0" };
const GENERIC_WORDS = new Set(
  "the and for with from major minor flat sharp piano violin cello flute horn quartet quintet trio sonata sonatas concerto symphony string orchestra voice dur moll".split(" "),
);
const MAX_LINE_LENGTH = 300;
const MAX_YEAR_SPREAD = 5;
const MIN_SCORE = 0.9;
const MIN_TITLE_LENGTH_WITHOUT_CATALOGUE = 14;

// Schubert's Wikipedia list puts the publication year first, not the
// composition year, so the extracted value is misleading.
const EXCLUDED_COMPOSERS = new Set(["Franz Schubert"]);

const CATALOGUE_REGEX =
  /\b(op|bwv|kv|k|hob|d|s|rv|hwv|woo|b|h|l|sz|bb|fs|trv|m|wab|jb|jw|r|a|twv)\.\s*((?:[ivxlc]+[a-z]?:)?[a-z]?\d+[a-z]?)/gi;

function normalize(value) {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&#?\w+;/g, " ")
    .toLowerCase();
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function plainWords(value) {
  return normalize(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function catalogueIds(title) {
  return [...normalize(title).matchAll(CATALOGUE_REGEX)].map(
    ([, prefix, number]) => ({ prefix, number }),
  );
}

function matchesCatalogue(prefix, number, line) {
  const escaped = escapeRegex(number);

  if (prefix === "hob") {
    return new RegExp(`(^|[^a-z0-9])${escaped}(?![a-z0-9:])`).test(line);
  }

  // Either "Op. 57" anywhere, or a table row that starts with the number.
  return (
    new RegExp(`\\b${prefix}\\.?\\s*(posth\\.?\\s*)?${escaped}(?![0-9a-z])`).test(
      line,
    ) || new RegExp(`^${escaped}(?![0-9a-z])`).test(line)
  );
}

export function isReliable(proposal) {
  const rawLine = proposal.sourceLine || "";
  const line = normalize(rawLine).trim();

  if (EXCLUDED_COMPOSERS.has(proposal.composerName)) {
    return false;
  }

  if (proposal.score < MIN_SCORE || rawLine.length > MAX_LINE_LENGTH) {
    return false;
  }

  // Uncertain rows ("or before", "c.", "?") are not facts worth storing.
  if (/\b(or before|or earlier|or later|before|after|by|c|ca|circa)\.?\s*1\d{3}|or (before|earlier|later)|\d{4}\s*\?/.test(line)) {
    return false;
  }

  const years = [...line.matchAll(/\b(1[0-9]{3}|20[0-9]{2})\b/g)].map((match) =>
    Number(match[1]),
  );

  // Rows mixing composition, publication or revision years are ambiguous.
  if (Math.max(...years) - Math.min(...years) > MAX_YEAR_SPREAD) {
    return false;
  }

  const ids = catalogueIds(proposal.workTitle);

  if (ids.length > 0) {
    return ids.every(({ prefix, number }) =>
      matchesCatalogue(prefix, number, line),
    );
  }

  const titleWords = plainWords(proposal.workTitle);
  return (
    titleWords.length >= MIN_TITLE_LENGTH_WITHOUT_CATALOGUE &&
    ` ${plainWords(rawLine)} `.includes(` ${titleWords} `)
  );
}

async function fetchJson(url, headers = {}) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(url, {
      headers: { ...REQUEST_HEADERS, ...headers },
    });

    if (response.ok) {
      return response.json();
    }

    await new Promise((resolve) => setTimeout(resolve, 5000 * (attempt + 1)));
  }

  throw new Error(`Failed request: ${url.slice(0, 120)}`);
}

async function inBatches(items, size, task) {
  const results = [];

  for (let index = 0; index < items.length; index += size) {
    results.push(...(await Promise.all(items.slice(index, index + size).map(task))));
  }

  return results;
}

async function loadOpenOpus() {
  const letters = "abcdefghijklmnopqrstuvwxyz".split("");
  const lists = await inBatches(letters, 6, (letter) =>
    fetchJson(`https://api.openopus.org/composer/list/name/${letter}.json`),
  );
  const composers = new Map();
  lists.forEach((list) =>
    (list.composers || []).forEach((item) => composers.set(item.id, item)),
  );

  return inBatches([...composers.values()], 8, async (composer) => ({
    name: composer.complete_name,
    birth: Number.parseInt(composer.birth, 10) || null,
    death: Number.parseInt(composer.death, 10) || new Date().getFullYear(),
    works:
      (
        await fetchJson(
          `https://api.openopus.org/work/list/composer/${composer.id}/genre/all.json`,
        )
      ).works || [],
  }));
}

async function loadWikidata(names) {
  const chunks = [];

  for (let index = 0; index < names.length; index += 55) {
    chunks.push(names.slice(index, index + 55));
  }

  const pages = await inBatches(chunks, 2, (chunk) => {
    const query = `SELECT ?w ?cl ?wl ?cat ?d ?k WHERE {
      VALUES ?cl { ${chunk.map((name) => `${JSON.stringify(name)}@en`).join(" ")} }
      ?c rdfs:label ?cl ; wdt:P106 ?occ .
      VALUES ?occ { wd:Q36834 wd:Q158852 wd:Q486748 }
      ?w wdt:P86 ?c .
      VALUES (?a ?b ?k) { (p:P571 psv:P571 1) (p:P577 psv:P577 2) (p:P1191 psv:P1191 3) }
      ?w ?a ?s . ?s ?b ?v .
      ?v wikibase:timeValue ?d ; wikibase:timePrecision ?p . FILTER(?p >= 9)
      OPTIONAL { ?w wdt:P528 ?cat }
      ?w rdfs:label ?wl FILTER(lang(?wl) = "en") }`;

    return fetchJson(
      `https://query.wikidata.org/sparql?query=${encodeURIComponent(query)}`,
      { Accept: "application/sparql-results+json" },
    );
  });

  const works = new Map();
  pages
    .flatMap((page) => page.results.bindings)
    .forEach(({ w, cl, wl, cat, d, k }) => {
      const work = works.get(w.value) || {
        composer: cl.value,
        title: wl.value,
        catalogue: new Set(),
        years: { 1: new Set(), 2: new Set(), 3: new Set() },
      };
      work.years[k.value].add(Number.parseInt(d.value, 10));
      if (cat) {
        work.catalogue.add(cat.value);
      }
      works.set(w.value, work);
    });

  return [...works.values()];
}

// Composition year first, then publication, then first performance.
function wikidataYear(work, composer) {
  for (const kind of [1, 2, 3]) {
    const years = [...work.years[kind]].filter((year) =>
      isPlausible(year, composer),
    );

    if (years.length > 0) {
      return Math.max(...years) - Math.min(...years) <= MAX_YEAR_SPREAD
        ? Math.min(...years)
        : null;
    }
  }

  return null;
}

function isPlausible(year, composer) {
  return (
    (!composer.birth || year >= composer.birth + 5) && year <= composer.death
  );
}

function meaningfulWords(title) {
  return plainWords(title)
    .split(" ")
    .filter((word) => /^[a-z]{3,}$/.test(word) && !GENERIC_WORDS.has(word));
}

function sameCatalogue(ids, work) {
  const codes = [
    ...[...work.catalogue].map((code) => normalize(code)),
    normalize(work.title),
  ].map((code) => code.replace(/[^a-z0-9:]+/g, " ").trim());

  return ids.every(({ prefix, number }) =>
    codes.some(
      (code) =>
        code === number ||
        new RegExp(`(^| )(${prefix}|kv?) ?${escapeRegex(number)}( |$)`).test(code),
    ),
  );
}

function matchWikidata(work, candidates, composer) {
  const ids = catalogueIds(work.title);
  const words = new Set(meaningfulWords(work.title));
  const wanted = plainWords(work.title);
  const matches = candidates.filter((candidate) => {
    if (ids.length === 0) {
      return words.size > 0 && plainWords(candidate.title) === wanted;
    }

    // "op. 10, no. 3" is one piece of a set: the set's number is not enough.
    const number = normalize(work.title).match(/op\. ?\d+[a-z]?,? no\. ?(\d+)/);
    if (
      number &&
      ids.every(({ prefix }) => prefix === "op") &&
      !new RegExp(`(no|nr|/) ?\\.? ?${number[1]}(\\D|$)`).test(
        [normalize(candidate.title), ...candidate.catalogue].join(" ").toLowerCase(),
      )
    ) {
      return false;
    }

    const candidateWords = meaningfulWords(candidate.title);
    return (
      sameCatalogue(ids, candidate) &&
      (words.size === 0 ||
        candidateWords.length === 0 ||
        candidateWords.some((word) => words.has(word)))
    );
  });
  const years = new Set(
    matches.map((match) => wikidataYear(match, composer)).filter(Boolean),
  );

  return years.size === 1 ? [...years][0] : null;
}

async function main() {
  const reportPaths = process.argv.slice(2);
  const reports = await Promise.all(
    reportPaths.map(async (path) => JSON.parse(await readFile(path, "utf8"))),
  );
  const keyOf = (composer, title) =>
    `${plainWords(composer)}|${plainWords(title)}`;
  const wikipedia = new Map(
    reports
      .flatMap((report) => report.proposals)
      .filter(isReliable)
      .map((item) => [
        keyOf(item.composerName, item.workTitle),
        item.proposedPublicationYear,
      ]),
  );

  const composers = await loadOpenOpus();
  const wikidata = Map.groupBy(
    await loadWikidata(composers.map((composer) => composer.name)),
    (work) => work.composer,
  );

  const dates = {};
  const stats = { works: 0, wikipedia: 0, wikidata: 0, both: 0, conflicts: 0 };

  composers.forEach((composer) => {
    composer.works.forEach((work) => {
      const first = wikipedia.get(keyOf(composer.name, work.title));
      const fromWikipedia = first && isPlausible(first, composer) ? first : null;
      const fromWikidata = matchWikidata(
        work,
        wikidata.get(composer.name) || [],
        composer,
      );

      stats.works += 1;
      stats.wikipedia += fromWikipedia ? 1 : 0;
      stats.wikidata += fromWikidata ? 1 : 0;

      if (fromWikipedia && fromWikidata) {
        stats.both += 1;

        if (Math.abs(fromWikipedia - fromWikidata) > MAX_DISAGREEMENT) {
          stats.conflicts += 1;
          if (process.env.VERBOSE) {
            console.log(composer.name, "|", work.title, fromWikipedia, fromWikidata);
          }
          return;
        }
      }

      if (fromWikipedia || fromWikidata) {
        dates[work.id] = fromWikipedia || fromWikidata;
      }
    });
  });

  await mkdir("data", { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(dates, null, 0)}\n`, "utf8");
  console.log({ ...stats, dated: Object.keys(dates).length });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
