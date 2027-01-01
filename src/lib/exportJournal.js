import { getConcerts } from "./concerts.js";
import { CREDIT_FIELDS } from "./eveningFields.js";

// The importer reads the same columns, except the comment.
const COLUMNS = [
  "Date",
  "Place",
  ...CREDIT_FIELDS.map((field) => field.label),
  "Soloists",
  "Composer",
  "Work",
  "Comment",
];

// A spreadsheet would run a text that starts like a formula.
function toCell(value) {
  const text = String(value || "").replace(/\s*\r?\n\s*/g, " ");
  const safe = /^[=+@-]/.test(text) ? `'${text}` : text;
  return /[";]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function createJournalCsv(logs) {
  const rows = logs.flatMap((log) => {
    const composer = [log.works?.composers].flat()[0];
    return getConcerts(log).map((concert) => [
      concert.date,
      concert.place,
      ...CREDIT_FIELDS.map((field) => concert[field.name]),
      (concert.vocals || [])
        .filter((line) => line.name)
        .map((line) => `${line.name.replace(/[()]/g, "")} (${line.role})`)
        .join(", "),
      composer?.name,
      log.works?.title,
      concert.comment,
    ]);
  });
  rows.sort((left, right) => (left[0] || "").localeCompare(right[0] || ""));

  // The mark at the start tells Excel that accents are in UTF-8.
  return `\ufeff${[COLUMNS, ...rows].map((row) => row.map(toCell).join(";")).join("\r\n")}\r\n`;
}
