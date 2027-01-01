import { createConcertId } from "./concerts.js";
import { msg } from "./i18n.js";

export const RECORD_FORMATS = [
  msg("Vinyl"),
  msg("CD"),
  msg("Digital"),
  msg("Other"),
];

// details.bought is a list of records. Entries saved before that change hold a
// single object, read here as a list of one.
export function getRecords(log) {
  if (!log?.categories?.includes("bought")) {
    return [];
  }

  const bought = log.details?.bought;
  const list = Array.isArray(bought) ? bought : [bought || {}];
  return list.map((record, index) => ({
    ...record,
    id: record.id || `first-${index}`,
  }));
}

const normalize = (value) => (value || "").trim().toLowerCase();

export function isSameRecord(left, right) {
  return ["format", "orchestra", "conductor"].every(
    (field) => normalize(left[field]) === normalize(right[field]),
  );
}

// Adds a record unless the list already has it.
export function addRecord(records, record) {
  return records.some((item) => isSameRecord(item, record))
    ? records
    : [...records, { ...record, id: createConcertId() }];
}
