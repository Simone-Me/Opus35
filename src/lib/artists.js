import { CREDIT_FIELDS } from "./eveningFields.js";
import { getConcerts } from "./concerts.js";
import { fold } from "./importer/normalize.js";

// "Martha Argerich, Mischa Maisky" are two people. Names of orchestras and
// companies are never cut.
const SEPARATORS = /(\s*[,;&/]\s*)/;

// "Yuja Wang (piano)" and "yuja wang" are the same artist.
export function getArtistKey(name) {
  return fold(name)
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// The single people in a field: "Yuja Wang (Piano), Klaus Mäkelä" gives two.
export function getNames(value, isGroup) {
  return splitNames(value, isGroup).map(cleanName);
}

const cleanName = (name) => name.replace(/\s*\([^)]*\)/g, "").trim();

function splitNames(value, isGroup) {
  const names = isGroup ? [value || ""] : (value || "").split(SEPARATORS);
  return names.filter((name) => getArtistKey(name));
}

function readCredits(concert) {
  return [
    ...CREDIT_FIELDS.flatMap(({ name, label, isGroup = false }) =>
      splitNames(concert[name], isGroup).map((text) => ({
        name: cleanName(text),
        role: label,
        isGroup,
      })),
    ),
    ...(concert.vocals || []).flatMap(({ role, name }) => {
      const isGroup = role === "Choir";
      return splitNames(name, isGroup).map((text) => ({
        name: cleanName(text),
        role: role || "Other",
        isGroup,
      }));
    }),
  ];
}

// Everybody found in the evenings:
// [{ key, name, isGroup, roles: [], evenings: [] }]
export function getArtists(evenings) {
  const artists = new Map();

  evenings.forEach((evening) => {
    readCredits({
      ...evening,
      vocals: [
        ...evening.vocals,
        ...evening.works.flatMap((work) => work.ownVocals || []),
      ],
    })
      .concat(evening.works.flatMap((work) => readCredits(work.own || {})))
      .forEach(({ name, role, isGroup }) => {
        const key = getArtistKey(name);
        const artist = artists.get(key) || {
          key,
          isGroup,
          spellings: new Map(),
          roles: new Set(),
          evenings: new Set(),
        };
        artist.spellings.set(name, (artist.spellings.get(name) || 0) + 1);
        artist.roles.add(role);
        artist.evenings.add(evening);
        artists.set(key, artist);
      });
  });

  return [...artists.values()].map(({ spellings, ...artist }) => ({
    ...artist,
    name: [...spellings].sort((left, right) => right[1] - left[1])[0][0],
    roles: [...artist.roles],
    evenings: [...artist.evenings],
  }));
}

function getDistance(left, right) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];

    for (let column = 1; column <= right.length; column += 1) {
      current[column] = Math.min(
        previous[column] + 1,
        current[column - 1] + 1,
        previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1),
      );
    }

    previous = current;
  }

  return previous[right.length];
}

// "K. Mäkelä", "Mäkelä" and "Klaus Mäkelä", or a typing mistake.
function looksLikeSame(left, right) {
  if (left.isGroup !== right.isGroup) {
    return false;
  }

  const [short, long] = [left.key, right.key].sort(
    (first, second) => first.length - second.length,
  );

  if (!left.isGroup) {
    const shortWords = short.split(" ");
    const longWords = long.split(" ");
    const isShortened =
      shortWords.at(-1) === longWords.at(-1) &&
      shortWords.length <= longWords.length &&
      shortWords.slice(0, -1).every(
        (word, index) =>
          word === longWords[index] ||
          (word.length === 1 && longWords[index].startsWith(word)),
      );

    if (isShortened) {
      return true;
    }
  }

  const limit = long.length >= 12 ? 2 : 1;
  return (
    short.length >= 6 &&
    long.length - short.length <= limit &&
    short.replace(/\D/g, "") === long.replace(/\D/g, "") &&
    getDistance(short, long) <= limit
  );
}

export function getPairKey(left, right) {
  return [left.key, right.key].sort().join("|");
}

// Pairs that may be one artist, for the user to decide. The fuller name first.
export function getSimilarArtists(artists, dismissed = new Set()) {
  const pairs = [];

  artists.forEach((left, index) => {
    artists.slice(index + 1).forEach((right) => {
      if (looksLikeSame(left, right) && !dismissed.has(getPairKey(left, right))) {
        pairs.push(
          left.key.length >= right.key.length ? [left, right] : [right, left],
        );
      }
    });
  });

  return pairs;
}

// Changes that write "name" in place of an artist in the whole journal.
export function getRenameChanges(logs, artist, name) {
  const replace = (value, isGroup) =>
    (isGroup ? [value || ""] : (value || "").split(SEPARATORS))
      .map((part) =>
        getArtistKey(part) === artist.key
          ? part.replace(part.replace(/\s*\([^)]*\)/g, "").trim(), () => name)
          : part,
      )
      .join("");

  return logs.flatMap((log) =>
    getConcerts(log).flatMap((concert) => {
      const next = {};

      CREDIT_FIELDS.forEach((field) => {
        const value = replace(concert[field.name], field.isGroup);

        if (value !== (concert[field.name] || "")) {
          next[field.name] = value;
        }
      });

      const vocals = (concert.vocals || []).map((line) => ({
        ...line,
        name: replace(line.name, line.role === "Choir"),
      }));

      if (vocals.some((line, index) => line.name !== (concert.vocals[index].name || ""))) {
        next.vocals = vocals;
      }

      return Object.keys(next).length > 0
        ? [{ workId: log.work_id, concert: { id: concert.id, ...next }, isCorrection: true }]
        : [];
    }),
  );
}
