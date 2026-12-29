import { fold } from "./normalize.js";

// Month names in English, French, Italian, Spanish and German, without accents.
const MONTHS = [
  "january|janvier|gennaio|enero|januar|jan|janv|gen|ene",
  "february|fevrier|febbraio|febrero|februar|feb|fev|fevr|febr",
  "march|mars|marzo|marz|mar",
  "april|avril|aprile|abril|apr|avr|abr",
  "may|mai|maggio|mayo|mag",
  "june|juin|giugno|junio|juni|jun|giu",
  "july|juillet|luglio|julio|juli|jul|juil|lug",
  "august|aout|agosto|aug|ago",
  "september|septembre|settembre|septiembre|setiembre|sept|sep|set",
  "october|octobre|ottobre|octubre|oktober|oct|ott|okt",
  "november|novembre|noviembre|nov",
  "december|decembre|dicembre|diciembre|dezember|dec|dic|dez",
];
const WEEKDAYS = [
  "sunday|dimanche|domenica|domingo|sonntag|sun|dim|dom",
  "monday|lundi|lunedi|lunes|montag|mon|lun",
  "tuesday|mardi|martedi|martes|dienstag|tue|tues|mar",
  "wednesday|mercredi|mercoledi|miercoles|mittwoch|wed|mer|mie",
  "thursday|jeudi|giovedi|jueves|donnerstag|thu|thur|thurs|jeu|gio|jue",
  "friday|vendredi|venerdi|viernes|freitag|fri|ven|vie",
  "saturday|samedi|sabato|sabado|samstag|sat|sam|sab",
];

const MONTH = `(${MONTHS.join("|")})`;
const WEEKDAY = `(${WEEKDAYS.join("|")})`;
const ORDINAL = "(?:er|st|nd|rd|th|\\.|º|°)?";
const JOINER = "(?:\\s*(?:,|&|/|-|\\bet\\b|\\band\\b|\\be\\b|\\by\\b|\\bund\\b|\\bau\\b|\\bal\\b|\\bto\\b|\\bbis\\b)\\s*)";
const DAYS = `((?:\\d{1,2}${ORDINAL}${JOINER}(?:${WEEKDAY}\\.?\\s+)?)*\\d{1,2})${ORDINAL}`;

const DAY_MONTH = new RegExp(
  `(?<![\\d.])${DAYS}\\s+(?:de\\s+|of\\s+)?${MONTH}\\b\\.?,?(?:\\s+(?:de\\s+|del\\s+)?(\\d{4})\\b)?`,
);
const MONTH_DAY = new RegExp(
  `\\b${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?![:h.]\\d)(?:,?\\s+(\\d{4})\\b)?`,
);
const ISO = /\b(\d{4})-(\d{2})-(\d{2})(?!\d)/;
const NUMERIC = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/;
const WEEKDAY_DAY = new RegExp(`\\b${WEEKDAY}\\.?,?\\s+(\\d{1,2})\\b(?![:h./]\\d|\\s*h)`);
const MONTH_HEADING = new RegExp(`^\\W*${MONTH}\\s+(\\d{4})\\W*$`);
const SEASON = /\b(20\d\d)\s*[-/]\s*(?:20)?(\d\d)\b(?!\s*-\s*\d)/;

function indexOfName(names, value) {
  return names.findIndex((group) => group.split("|").includes(value));
}

function toKey(year, month, day) {
  const date = new Date(Date.UTC(year, month, day));

  // Rejects impossible days such as 31 April.
  return date.getUTCMonth() === month && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
}

function findWeekday(text) {
  const match = text.match(new RegExp(`\\b${WEEKDAY}\\b`));
  return match ? indexOfName(WEEKDAYS, match[1]) : -1;
}

const DATE_WORDS = new RegExp(
  `\\b(?:${MONTH}|${WEEKDAY}|et|and|e|y|und|au|al|to|bis|du|dal|del|de|of|le|il|el|on|a|at|ore|alle|las|h|pm|am|uhr|\\d+(?:er|st|nd|rd|th|h\\d*)?)\\b`,
  "g",
);

// True when a line says when the concert is, and nothing else.
export function isDateOnly(line) {
  return fold(line).replace(DATE_WORDS, "").replace(/[^a-z]/g, "").length < 3;
}

// Reads dates line by line and remembers what earlier lines said, because
// season programs often write the year or the month only once.
export function createDateReader(fullText, today) {
  const todayTime = Date.parse(`${today}T00:00:00Z`);
  const maxYear = Number(today.slice(0, 4)) + 4;
  const season = fold(fullText).match(SEASON);
  const seasonStart =
    season && (Number(season[1]) + 1) % 100 === Number(season[2])
      ? Number(season[1])
      : null;
  let heading = null;
  let previous = null;

  function guessYear(month, day, weekday) {
    if (seasonStart) {
      return seasonStart + (month >= 7 ? 0 : 1);
    }

    if (previous?.isYearKnown) {
      return previous.year + (month < previous.month ? 1 : 0);
    }

    const thisYear = Number(today.slice(0, 4));
    let best = null;

    for (let year = thisYear - 6; year <= thisYear + 2; year += 1) {
      const key = toKey(year, month, day);
      const time = Date.parse(`${key}T00:00:00Z`);

      if (key && (weekday < 0 || new Date(time).getUTCDay() === weekday)) {
        const distance = Math.abs(time - todayTime);

        if (!best || distance < best.distance) {
          best = { year, distance };
        }
      }
    }

    return best?.year ?? thisYear;
  }

  function build({ days, month, year, weekday }) {
    const isYearKnown = Boolean(year);
    const finalYear = year || guessYear(month, days[0], weekday);

    if (month < 0 || month > 11 || finalYear < 1950 || finalYear > maxYear) {
      return null;
    }

    const dates = days
      .map((day) => toKey(finalYear, month, day))
      .filter(Boolean);

    if (dates.length === 0) {
      return null;
    }

    previous = {
      year: finalYear,
      month,
      isYearKnown: isYearKnown || Boolean(previous?.isYearKnown),
    };
    return {
      dates,
      isYearGuessed: !isYearKnown && !seasonStart && !previous.isYearKnown,
    };
  }

  return function readDates(line) {
    const text = fold(line);
    const weekday = findWeekday(text);
    let match = text.match(MONTH_HEADING);

    if (match) {
      heading = { month: indexOfName(MONTHS, match[1]), year: Number(match[2]) };
      return null;
    }

    if ((match = text.match(ISO))) {
      return build({
        days: [Number(match[3])],
        month: Number(match[2]) - 1,
        year: Number(match[1]),
      });
    }

    if ((match = text.match(NUMERIC))) {
      let [day, month] = [Number(match[1]), Number(match[2])];

      if (month > 12) {
        [day, month] = [month, day];
      }

      return build({
        days: [day],
        month: month - 1,
        year: match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]),
      });
    }

    if ((match = text.match(DAY_MONTH))) {
      return build({
        days: match[1].match(/\d+/g).map(Number),
        month: indexOfName(MONTHS, match[3]),
        year: Number(match[4]) || null,
        weekday,
      });
    }

    if ((match = text.match(MONTH_DAY))) {
      return build({
        days: [Number(match[2])],
        month: indexOfName(MONTHS, match[1]),
        year: Number(match[3]) || null,
        weekday,
      });
    }

    if (heading && (match = text.match(WEEKDAY_DAY))) {
      return build({
        days: [Number(match[2])],
        month: heading.month,
        year: heading.year,
      });
    }

    return null;
  };
}
