import {
  AMBIGUOUS_SURNAMES,
  COMPOSER_ALIASES,
  WORK_ALIASES,
} from "./aliases.js";
import { fold, toTokens } from "./normalize.js";

const EXACT_TOKEN = /^(cat|op|no|key):/;
const UNKNOWN_WORD_WEIGHT = 0.35;
const STAGE_GENRES = new Set(["Stage", "Ballet", "Dance"]);
export const MIN_SCORE = 0.5;
export const SURE_SCORE = 0.75;

const LETTER = "[\\p{L}\\p{N}]";

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wholeWord(text, flags = "gu") {
  return new RegExp(`(?<!${LETTER})${escapeRegex(text)}(?!${LETTER})`, flags);
}

function tokensOfKind(tokens, kind) {
  return [...tokens].filter((token) => token.startsWith(kind));
}

// "op. 18 no. 1" and "op. 18 no. 2", or two different keys, are never the
// same work even when every other word is equal.
function hasConflict(left, right) {
  return ["op:", "no:", "key:", "cat:"].some((kind) => {
    let ours = tokensOfKind(left, kind);
    let theirs = tokensOfKind(right, kind);

    if (kind === "cat:") {
      const system = (token) => token.split("-")[0];
      ours = ours.filter((a) => theirs.some((b) => system(a) === system(b)));
      theirs = theirs.filter((a) => ours.some((b) => system(a) === system(b)));
    }

    return (
      ours.length > 0 &&
      theirs.length > 0 &&
      !ours.some((token) => theirs.includes(token))
    );
  });
}

// works: [{ id, title, genre, popularity, composer: { id, name, complete_name } }]
export function createMatcher(works) {
  const composers = new Map();

  works.forEach((work) => {
    const { composer } = work;

    if (!composers.has(composer.id)) {
      const key = fold(composer.name);
      const surname = key.split(",")[0].replace(/ jr$/, "");
      const givenNames = fold(composer.complete_name || "")
        .split(/[\s.-]+/)
        .filter((name) => name.length > 1 && !surname.includes(name));

      composers.set(composer.id, {
        ...composer,
        key,
        surname,
        givenNames,
        works: [],
        weights: null,
      });
    }

    composers.get(composer.id).works.push(work);
  });

  const bySurname = new Map();
  composers.forEach((composer) => {
    bySurname.set(composer.surname, [
      ...(bySurname.get(composer.surname) || []),
      composer,
    ]);
  });
  // The plain name ("Bach", "Strauss") comes before "Bach, C.P.E.".
  bySurname.forEach((group) =>
    group.sort((left, right) => left.key.length - right.key.length),
  );

  const spellings = [...bySurname.keys()].flatMap((surname) => [
    [surname, surname],
    ...(COMPOSER_ALIASES[surname]?.split(" ") || []).map((alias) => [
      alias,
      surname,
    ]),
  ]);
  const spellingRegexes = spellings
    .sort((left, right) => right[0].length - left[0].length)
    .map(([spelling, surname]) => [wholeWord(spelling), surname]);

  function pickComposer(surname, before, after) {
    const group = bySurname.get(surname);
    const around = `${before.split(/[,;:|]/).pop()} ${after.split(/[,;:|(]/)[0]}`;
    const words = around.split(/[\s.-]+/).filter(Boolean);

    if (surname === "strauss" && /\b(johann|jr|fils|figlio|hijo|sohn|ii)\b/.test(around)) {
      return { composer: group.find((item) => item.key.includes("jr")), hasGivenName: true };
    }

    const compact = around.replace(/[\s.]/g, "");
    const byInitials = group.find(
      (item) =>
        item.key.includes(",") &&
        compact.includes(item.key.split(",")[1].replace(/[\s.]/g, "")),
    );

    if (byInitials && byInitials.key.split(",")[1].trim().length > 2) {
      return { composer: byInitials, hasGivenName: true };
    }

    const ranked = group
      .map((item) => ({
        item,
        hits: item.givenNames.filter((name) => words.includes(name)).length,
      }))
      .sort((left, right) => right.hits - left.hits);

    return { composer: ranked[0].item, hasGivenName: ranked[0].hits > 0 };
  }

  // Every composer named in a line, in order, with the position of the name.
  function findComposers(line) {
    const text = fold(line);
    const isSameLength = text.length === line.length;
    const taken = [];

    spellingRegexes.forEach(([regex, surname]) => {
      for (const match of text.matchAll(regex)) {
        const start = match.index;
        const end = start + match[0].length;

        if (
          taken.some((item) => start < item.end && end > item.start) ||
          (isSameLength && line[start] === line[start].toLowerCase() && !/^d'/.test(match[0]))
        ) {
          continue;
        }

        const { composer, hasGivenName } = pickComposer(
          surname,
          text.slice(0, start),
          text.slice(end),
        );
        const rest = text.slice(0, start) + text.slice(end);
        taken.push({
          composer,
          start,
          end,
          isCertain:
            hasGivenName ||
            !AMBIGUOUS_SURNAMES.has(surname) ||
            !/[a-z]{2}/.test(rest),
        });
      }
    });

    return taken.sort((left, right) => left.start - right.start);
  }

  function getWeights(composer) {
    if (!composer.weights) {
      const counts = new Map();
      composer.indexed = composer.works.map((work) => {
        const main = work.title.replace(/,\s*(for|from|suite|opera|ballet)\b.*$/i, "");
        const tokens = toTokens(work.title);
        tokens.forEach((token) =>
          counts.set(token, (counts.get(token) || 0) + 1),
        );
        return { work, tokens, mainTokens: toTokens(main) };
      });
      const total = composer.works.length;
      composer.weights = new Map(
        [...counts].map(([token, count]) => [
          token,
          1 + Math.log((total + 1) / count),
        ]),
      );
      composer.averageWeight =
        [...composer.weights.values()].reduce((sum, value) => sum + value, 0) /
        composer.weights.size;
    }

    return composer.weights;
  }

  function removeComposerName(line, composer) {
    let text = fold(line);
    const names = [
      composer.surname,
      ...(COMPOSER_ALIASES[composer.surname]?.split(" ") || []),
      ...composer.givenNames,
    ];
    names.forEach((name) => {
      text = text.replace(wholeWord(name), " ");
    });
    // Life dates, as in "Gustav Mahler (1860-1911)".
    return text.replace(/\(?\b1[0-9]{3}\s*-\s*(?:1[0-9]{3}|20\d\d)?\)?/g, " ");
  }

  // Best works of one composer for a line of text, best first.
  function rankWorks(line, composer) {
    const lineTokens = toTokens(removeComposerName(line, composer));
    const weights = getWeights(composer);

    if (lineTokens.size === 0) {
      return [];
    }

    let lineWeight = 0;
    lineTokens.forEach((token) => {
      lineWeight +=
        weights.get(token) ??
        (EXACT_TOKEN.test(token) ? 0 : composer.averageWeight * UNKNOWN_WORD_WEIGHT);
    });

    return composer.indexed
      .map(({ work, tokens, mainTokens }) => {
        const common = [...lineTokens].filter((token) => tokens.has(token));

        if (common.length === 0 || hasConflict(lineTokens, tokens)) {
          return null;
        }

        const sum = (list) =>
          list.reduce((total, token) => total + (weights.get(token) || 0), 0);
        // Catalog numbers missing from the line say nothing against a work.
        const titleTokens = [...mainTokens].filter(
          (token) => !EXACT_TOKEN.test(token) || token.startsWith("no:"),
        );
        const titleWeight = sum(titleTokens) || 1;
        const inLine = sum(common) / lineWeight;
        const inTitle =
          sum(common.filter((token) => titleTokens.includes(token))) / titleWeight;
        let score = 0.6 * inLine + 0.4 * inTitle;

        if (common.some((token) => token.startsWith("cat:"))) {
          score = Math.max(score, 0.96);
        } else if (common.some((token) => token.startsWith("op:"))) {
          score = Math.max(score, 0.75 + 0.2 * score);
        }

        return { work, score: Math.min(score, 0.99) + (work.popularity ? 0.01 : 0) };
      })
      .filter(Boolean)
      .sort(
        (left, right) =>
          right.score - left.score || left.work.title.length - right.work.title.length,
      );
  }

  const aliases = WORK_ALIASES.flatMap(([surname, fragments, titles]) => {
    const composer = bySurname.get(surname)?.[0];
    const work = composer?.works
      .filter(({ title }) =>
        fragments.split("|").some((fragment) => fold(title).includes(fragment)),
      )
      .sort((left, right) => left.title.length - right.title.length)[0];

    return work
      ? titles.split("|").map((title) => ({ title, regex: wholeWord(title, "u"), composer, work }))
      : [];
  }).sort((left, right) => right.title.length - left.title.length);

  function findAlias(line, composer) {
    const text = fold(line);
    const matches = aliases.filter((alias) => alias.regex.test(text));
    const own = matches.find((alias) => alias.composer.id === composer?.id);

    if (own || composer) {
      return own;
    }

    // Without a composer the title must be nearly the whole line, and belong
    // to one composer only.
    const [first] = matches;
    const isWholeLine =
      first && text.replace(/[^a-z]/g, "").length <= first.title.replace(/[^a-z]/g, "").length + 4;
    return isWholeLine ? first : undefined;
  }

  const stageTitles = new Map();
  works.forEach((work) => {
    if (STAGE_GENRES.has(work.genre)) {
      const key = fold(work.title.split(/,|\(/)[0]).replace(/[^a-z]/g, "");
      stageTitles.set(key, [...(stageTitles.get(key) || []), work]);
    }
  });

  // { work, score } for a line, or null. The composer may be unknown.
  function matchWork(line, composer) {
    const alias = findAlias(line, composer);

    if (alias) {
      return { work: alias.work, score: 0.97 };
    }

    if (!composer) {
      const key = fold(line).replace(/[^a-z]/g, "");
      const candidates = key.length > 3 ? stageTitles.get(key) || [] : [];
      const best = [...candidates].sort(
        (left, right) =>
          (right.popularity || 0) - (left.popularity || 0) ||
          left.title.length - right.title.length,
      )[0];
      return best
        ? { work: best, score: candidates.length > 1 && !best.popularity ? 0.6 : 0.95 }
        : null;
    }

    const [best, second] = rankWorks(line, composers.get(composer.id));

    if (!best || best.score < MIN_SCORE) {
      return null;
    }

    // Two works fit almost equally well: propose one, but ask to check it.
    const isTie =
      second && best.score - second.score < 0.03 && best.score < 0.96;
    return {
      work: best.work,
      score: isTie ? Math.min(best.score, SURE_SCORE - 0.05) : best.score,
    };
  }

  // A row that already holds a title of the catalog needs no guess.
  function findExact(composerName, title) {
    const name = fold(composerName).trim();
    const wanted = fold(title).trim();
    const composer = [...composers.values()].find(
      (item) => item.key === name || fold(item.complete_name) === name,
    );
    return composer?.works.find((work) => fold(work.title).trim() === wanted);
  }

  return { findComposers, findExact, matchWork };
}
