import { getNames } from "./artists.js";
import { getConcerts } from "./concerts.js";
import { CREDIT_FIELDS } from "./eveningFields.js";
import { fold } from "./importer/normalize.js";
import { getRecords } from "./records.js";

const getKey = (name) => fold(name).replace(/\s+/g, " ").trim();

// Names already used in the journal, by form field, the most used first:
// { place: ["Philharmonie de Paris"], conductor: [], vocals: [], ... }
export function getSuggestions(logs) {
  const counts = new Map(
    ["place", ...CREDIT_FIELDS.map((field) => field.name), "vocals"].map(
      (field) => [field, new Map()],
    ),
  );

  function count(field, name) {
    const names = counts.get(field);
    const key = getKey(name);

    if (key) {
      const known = names.get(key) || { name: name.trim(), total: 0 };
      known.total += 1;
      names.set(key, known);
    }
  }

  logs.forEach((log) => {
    [...getConcerts(log), ...getRecords(log)].forEach((entry) => {
      count("place", entry.place || "");
      CREDIT_FIELDS.forEach(({ name, isGroup = false }) => {
        getNames(entry[name], isGroup).forEach((text) => count(name, text));
      });
      (entry.vocals || []).forEach((line) => {
        getNames(line.name, line.role === "Choir").forEach((text) =>
          count("vocals", text),
        );
      });
    });
  });

  return Object.fromEntries(
    [...counts].map(([field, names]) => [
      field,
      [...names.values()]
        .sort(
          (left, right) =>
            right.total - left.total || left.name.localeCompare(right.name),
        )
        .map(({ name }) => name),
    ]),
  );
}

// What the list shows for a typed text. "newName" is the text itself when
// nobody has that name yet.
export function filterSuggestions(names, text) {
  const key = getKey(text);

  return {
    matches: key ? names.filter((name) => getKey(name).includes(key)) : names,
    newName:
      key && !names.some((name) => getKey(name) === key) ? text.trim() : "",
  };
}
