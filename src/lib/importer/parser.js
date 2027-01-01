import { createDateReader, isDateOnly } from "./dates.js";
import { CREDIT_NAMES } from "../eveningFields.js";
import { looksLikeCredit, readField, readSoloists } from "./fields.js";
import { SURE_SCORE } from "./matcher.js";
import { readCalendar, readTable } from "./tables.js";

const MAX_UNKNOWN_LENGTH = 160;
// Movements ("II. Romance", "Allegro assai") are not separate works.
const MOVEMENT =
  /^(?:[IVX]+\s*[.–-]\s|(?:(?:allegro|andante|adagio|presto|largo|lento|moderato|vivace|scherzo|finale|menuetto|rondo|allegretto|andantino|larghetto|assai|molto|con|brio|moto|ma|non|troppo|poco|e|un)[\s.,:–-]*)+$)/i;
const HALL_INSIDE_VENUE = /^(?:grande |petite |gran )?(?:salle|sala|main hall|auditorium)\b/i;
const COMPOSER_LIST_SEPARATOR = /\s*(?:[,/;&]|\bet\b|\band\b|\be\b|\by\b|\bund\b)\s*/;

// "Lyon", "Klaus Mäkelä": a name with nothing that says what it is.
const BARE_NAME = /^\p{Lu}[\p{L}'’.-]+(?:\s(?:\p{Lu}[\p{L}'’.-]*|de|di|von|van|del|la|le)){0,3}$/u;

const SENTENCE_BREAK =
  /(?<=\p{L}{4})\.\s+(?=\p{Lu})|\s+(?:à la|au|avec|sous la|with the|with|at the|at|under|con la|con il|con|presso|alla|en el|en la|dans la)\s+/iu;

function splitPieces(line) {
  if (line.length > 90 && SENTENCE_BREAK.test(line)) {
    return line.split(SENTENCE_BREAK).flatMap(splitPieces);
  }

  return line
    .split(/\s+[-–—|·•]\s+|\s*[;|\t•]\s*|\s+\/\s+/)
    .map((piece) => piece.trim())
    .filter(Boolean);
}

function createEvent(dates, isYearGuessed = false) {
  return { dates, isYearGuessed, lines: [], preset: {} };
}

// Reads the lines of one evening: who plays, where, and which works.
function readEvent({ dates, isYearGuessed, lines, preset }, matcher, index) {
  const event = {
    id: `event-${index}`,
    date: dates[0] || "",
    dateOptions: dates,
    isYearGuessed,
    place: preset.place || "",
    ...Object.fromEntries(
      CREDIT_NAMES.map((field) => [field, preset[field] || ""]),
    ),
    vocals: preset.soloists ? readSoloists(preset.soloists) : [],
    works: [],
    unknown: [],
    isNameGuessed: false,
  };
  let current = null;
  let isCurrentUsed = true;

  // "Giselle" from "Adolphe Adam: Giselle", with or without a known composer.
  function getUnknownTitle(text, composer) {
    if (!composer) {
      return text.replace(/^[^:]*:\s*/, "");
    }

    const [mention] = matcher.findComposers(text);
    return mention
      ? text.slice(mention.end).replace(/^[\s,:.()\d–-]+/, "")
      : text;
  }

  function addUnknown(text, composer) {
    if (event.unknown.length < 20 && !event.unknown.some((item) => item.text === text)) {
      event.unknown.push({
        text: text.slice(0, MAX_UNKNOWN_LENGTH),
        composerName:
          composer?.name || (text.includes(":") ? text.split(":")[0].trim() : ""),
        title: getUnknownTitle(text, composer).slice(0, MAX_UNKNOWN_LENGTH),
      });
    }
  }

  function leaveComposer() {
    if (current && !isCurrentUsed) {
      addUnknown(current.complete_name || current.name, current);
    }
  }

  function addWork(match, text) {
    if (!event.works.some((item) => item.workId === match.work.id)) {
      event.works.push({
        workId: match.work.id,
        title: match.work.title,
        composerName: match.work.composer.name,
        isSure: match.score >= SURE_SCORE,
        text,
      });
    }
    isCurrentUsed = true;
  }

  function setField({ kind, value }) {
    if (kind === "credits") {
      value.names.forEach((name) => {
        event[name] ||= value.person.slice(0, 140);
      });
    } else if (kind === "vocal") {
      if (event.vocals.length < 20) {
        event.vocals.push(value);
      }
    } else if (
      !event[kind] ||
      (kind === "place" &&
        !preset.place &&
        HALL_INSIDE_VENUE.test(event.place) &&
        !HALL_INSIDE_VENUE.test(value))
    ) {
      event[kind] = value.slice(0, 140);
    } else if (kind === "orchestra" && value !== event.orchestra && value.length < 80) {
      event.vocals.push({ role: "Other", name: value });
    }
  }

  function readMusic(piece) {
    if (MOVEMENT.test(piece)) {
      return;
    }

    const found = matcher.findComposers(piece);

    if (found.length > 1) {
      // "Beethoven: Symphony no. 5, Brahms: ..." or "Symphony by X, Y by Z".
      const startsWithName = found[0].start < 25 && /^\P{L}*(?:\p{Lu}[\p{L}.'’-]*\s*)*$/u.test(piece.slice(0, found[0].start));
      const parts = startsWithName
        ? found.map((item, position) =>
            piece.slice(
              position === 0 ? 0 : item.start,
              found[position + 1]?.start,
            ),
          )
        : piece.split(COMPOSER_LIST_SEPARATOR);

      if (parts.length > 1) {
        parts.forEach((part) => readMusic(part.replace(/^[\s,;:]+|[\s,;:]+$/g, "")));
        return;
      }
    }

    const [mention] = found;

    if (mention) {
      const match = matcher.matchWork(piece, mention.composer);

      const title = piece.slice(mention.end).replace(/^[\s,:.()\d–-]+/, "");
      const isProse = title.length > 3 && /^\p{Ll}/u.test(title);

      if (!match && (!mention.isCertain || isProse)) {
        return;
      }

      leaveComposer();
      current = mention.composer;
      isCurrentUsed = false;

      if (match) {
        addWork(match, piece);
        // "Mozart: Symphony no. 40, Requiem"
        piece
          .split(/\s*,\s*/)
          .slice(1)
          .forEach((part) => {
            const extra = matcher.matchWork(part, current);

            if (extra?.score >= 0.85) {
              addWork(extra, part);
            }
          });
        return;
      }

      // More than a name: a title that is not in the catalog.
      if (title.length > 3 && piece.length < MAX_UNKNOWN_LENGTH) {
        addUnknown(piece, current);
        isCurrentUsed = true;
      }

      return;
    }

    const match = matcher.matchWork(piece, null) ||
      (current && piece.length < MAX_UNKNOWN_LENGTH && matcher.matchWork(piece, current));

    if (match) {
      addWork(match, piece);
      current = match.work.composer.id === current?.id ? current : null;
    } else if (looksLikeCredit(piece)) {
      addUnknown(piece);
    }
  }

  function readPiece(piece) {
    const field = readField(piece);

    if (!field) {
      return false;
    }

    setField(field);
    (field.rest || []).forEach((rest) => {
      if (!readPiece(rest)) {
        rest.split(/\s*,\s*/).forEach((part) => readPiece(part) || readMusic(part));
      }
    });
    return true;
  }

  // In "date – Lyon – Tosca – Name Surname" the order tells what a name is.
  function guessName(names) {
    const before = names.filter((name) => name.isBeforeWorks);
    const after = names.filter((name) => !name.isBeforeWorks);

    if (!event.place && before.length === 1) {
      event.place = before[0].text;
      event.isNameGuessed = true;
    }

    if (!event.conductor && after.length === 1 && after[0].text.includes(" ")) {
      event.conductor = after[0].text;
      event.isNameGuessed = true;
    }
  }

  lines.forEach((line) => {
    const worksBefore = event.works.length;
    const names = [];

    splitPieces(line).forEach((piece) => {
      if (readPiece(piece)) {
        return;
      }

      const before = event.works.length;
      readMusic(piece);

      if (event.works.length === before && piece.includes(",")) {
        // "Klaus Mäkelä, Lisa Batiashvili (violin), Orchestre de Paris"
        piece.split(/\s*,\s*/).forEach((part) => readPiece(part));
      } else if (
        event.works.length === before &&
        BARE_NAME.test(piece) &&
        !isDateOnly(piece) &&
        matcher.findComposers(piece).length === 0
      ) {
        names.push({
          text: piece,
          isBeforeWorks: event.works.length === worksBefore,
        });
      }
    });

    if (event.works.length > worksBefore) {
      guessName(names);
    }
  });
  leaveComposer();

  return event;
}

function splitEvents(text, today) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const readDates = createDateReader(text, today);
  const events = [];
  const beforeFirstDate = [];
  const dated = lines.map((line) => ({ line, found: readDates(line) }));

  dated.forEach(({ line, found }) => {
    const last = events.at(-1);

    if (!found) {
      (last ? last.lines : beforeFirstDate).push(line);
      return;
    }

    if (last && found.dates.every((date) => last.dates.includes(date))) {
      last.lines.push(line);
    } else if (last && last.lines.length === 1 && last.isDateOnly && isDateOnly(line)) {
      // Several dates in a row: the same program on more evenings.
      last.dates.push(...found.dates);
    } else {
      const event = createEvent([...found.dates], found.isYearGuessed);
      event.isDateOnly = isDateOnly(line);
      event.lines.push(line);
      events.push(event);
    }
  });

  return { events, beforeFirstDate };
}

// Lists where each date is written under its program instead of above it.
function hasDatesLast(events, beforeFirstDate, matcher) {
  const countWorks = (lines) =>
    readEvent({ ...createEvent([]), lines }, matcher, 0).works.length;

  return (
    events.length > 1 &&
    countWorks(events.at(-1).lines) === 0 &&
    countWorks(beforeFirstDate) > 0
  );
}

function mergeSameEvening(events) {
  const merged = new Map();

  events.forEach((event) => {
    const key = `${event.date}|${event.place.toLowerCase()}`;
    const first = event.date && merged.get(key);

    if (!first) {
      merged.set(event.date ? key : event.id, event);
      return;
    }

    CREDIT_NAMES.forEach((field) => {
      first[field] ||= event[field];
    });
    first.works.push(
      ...event.works.filter(
        (work) => !first.works.some((item) => item.workId === work.workId),
      ),
    );
    first.unknown.push(...event.unknown);
    first.vocals.push(
      ...event.vocals.filter(
        (line) =>
          !first.vocals.some(
            (item) => item.role === line.role && item.name === line.name,
          ),
      ),
    );
  });

  return [...merged.values()];
}

function readRows(rows, matcher, text, today) {
    const readDates = createDateReader(text, today);
    return rows.map(({ date, preset, composer, work, lines }, index) => {
        const found = date ? readDates(date) : null;
        const exact =
          composer && work ? matcher.findExact(composer, work) : undefined;
        const event = readEvent(
          { dates: found?.dates || [], isYearGuessed: Boolean(found?.isYearGuessed), preset, lines: exact ? [] : lines },
          matcher,
          index,
        );

        if (exact) {
          event.works.push({
            workId: exact.id,
            title: exact.title,
            composerName: exact.composer.name,
            isSure: true,
          });
        } else if (work && event.works.length === 0) {
          event.unknown = [
            {
              text: [composer, work].filter(Boolean).join(": "),
              composerName: composer || "",
              title: work,
            },
          ];
        }

        return event;
      });
}

// "Mahler: Symphony no. 2, Bernstein": the name at the start is the composer,
// also when the catalog does not know it or a conductor who composed follows.
function readListLine(line, matcher) {
  const event = readEvent({ ...createEvent([]), lines: [line] }, matcher, 0);
  const [, name, rest] = line.match(/^(.{2,60}?)(?::|\s[-–—])\s+(.{2,})$/) || [];

  // "Conductor: Claudio Abbado"
  if (!name || readField(line)) {
    return event;
  }

  const found = matcher.findComposers(name);
  const composer = found.length === 1 ? found[0].composer : null;
  const isRight = composer
    ? event.works.length > 0 &&
      event.works.every((work) => work.composerName === composer.name)
    : event.works.length > 0 || found.length > 0;

  if (isRight) {
    return event;
  }

  const [title] = rest.split(/\s[-–—|]\s|,\s/);
  // The title alone fits better, unless the comma was part of it.
  const [match] = (composer ? [title, rest] : [])
    .map((text) => matcher.matchWork(text, composer))
    .filter(Boolean)
    .sort((left, right) => right.score - left.score);
  return {
    ...event,
    isNamed: true,
    works: match
      ? [
          {
            workId: match.work.id,
            title: match.work.title,
            composerName: composer.name,
            isSure: match.score >= SURE_SCORE,
          },
        ]
      : [],
    unknown: match
      ? []
      : [
          {
            text: line,
            composerName: composer?.complete_name || name.trim(),
            title: title.trim(),
          },
        ],
  };
}

// Lists of records or of music: no dates, and one item for each line, or for
// each group of lines between empty lines (the back of a record, a photo).
export function parseItems(text, matcher, today) {
  const rows = readTable(text, { needsDate: false });

  if (rows) {
    return readRows(rows, matcher, text, today).map((event, index) => ({
      ...event,
      format: rows[index].preset.format || "",
    }));
  }

  const clean = (lines) => lines.map((line) => line.trim()).filter(Boolean);
  const groups = text
    .split(/\r?\n\s*\n/)
    .map((group) => clean(group.split(/\r?\n/)))
    .filter((lines) => lines.length > 0);
  const hasMusic = (event) =>
    event.works.length > 0 || event.unknown.length > 0;

  return groups
    .flatMap((lines) => {
      const items = lines.map((line) => readListLine(line, matcher));
      // A list names a work on most lines. On a cover the work, the composer
      // and the performers are each on their own line.
      const named = items.filter(
        (item) => item.isNamed || item.works.length > 0,
      ).length;
      const isList =
        lines.length === 1 || (named > 1 && named >= lines.length / 2);
      return isList
        ? items
        : [readEvent({ ...createEvent([]), lines }, matcher, 0)];
    })
    .filter(hasMusic)
    .map((event, index) => ({ ...event, id: `event-${index}` }));
}

// Finds concerts in a text. Nothing is stored or sent: text in, list out.
export function parseConcerts(text, matcher, today) {
  const rows = readCalendar(text) || readTable(text);

  if (rows) {
    return mergeSameEvening(readRows(rows, matcher, text, today));
  }

  const { events, beforeFirstDate } = splitEvents(text, today);

  if (events.length === 0) {
    events.push({ ...createEvent([]), lines: beforeFirstDate });
  } else if (events.length === 1) {
    events[0].lines.unshift(...beforeFirstDate);
  } else if (hasDatesLast(events, beforeFirstDate, matcher)) {
    let previousLines = beforeFirstDate;
    events.forEach((event) => {
      const [dateLine, ...following] = event.lines;
      event.lines = [...previousLines, dateLine];
      previousLines = following;
    });
  }

  return mergeSameEvening(
    events
      .map((event, index) => readEvent(event, matcher, index))
      .filter(
        (event) =>
          event.works.length > 0 || event.unknown.length > 0 || event.orchestra,
      ),
  );
}
