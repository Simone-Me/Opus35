// One work can be heard at many concerts: details.heard is a list. Entries
// saved before that change hold a single object, read here as a list of one.
const LEGACY_CONCERT_ID = "first";

export const EVENING_FIELDS = [
  "date",
  "place",
  "orchestra",
  "conductor",
  "stageDirector",
];

// The day changes at the user's midnight, not at midnight UTC.
export function toDayKey(value = new Date()) {
  const pad = (number) => String(number).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

export function getConcerts(log) {
  if (!log?.categories?.includes("heard")) {
    return [];
  }

  const heard = log.details?.heard;
  const list = Array.isArray(heard) ? heard : [heard || {}];

  return list
    .map((concert, index) => ({
      ...concert,
      id: concert.id || `${LEGACY_CONCERT_ID}-${index}`,
    }))
    .sort((left, right) =>
      (right.date || "").localeCompare(left.date || ""),
    );
}

export function createConcertId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// "scheduled" stays on a concert until the user says it took place:
// - "scheduled": not yet happened
// - "toConfirm": its day has passed and nobody confirmed it
// - "attended": everything else, the only ones counted in the stats
export function getConcertStatus(concert, today = toDayKey()) {
  const date = concert.date || "";

  if (date > today) {
    return "scheduled";
  }

  if (!concert.scheduled) {
    return "attended";
  }

  return date && date < today ? "toConfirm" : "scheduled";
}

// Called on every save. Saving a past concert is also a confirmation.
export function withScheduledFlag(concert, today = toDayKey()) {
  const { scheduled, ...rest } = concert;
  const date = concert.date || "";
  const isScheduled = date > today || (date === today && scheduled);
  return isScheduled ? { ...rest, scheduled: true } : rest;
}

function getComposerName(work) {
  const composer = Array.isArray(work?.composers)
    ? work.composers[0]
    : work?.composers;
  return composer?.name || "";
}

// All works heard on the same day in the same place are one evening.
export function getEveningsToConfirm(logs, today = toDayKey()) {
  const evenings = new Map();

  logs.forEach((log) => {
    getConcerts(log).forEach((concert) => {
      if (getConcertStatus(concert, today) !== "toConfirm") {
        return;
      }

      const key = `${concert.date}|${(concert.place || "").trim().toLowerCase()}`;
      const evening = evenings.get(key) || { id: key, vocals: [], works: [] };

      EVENING_FIELDS.forEach((field) => {
        evening[field] ||= concert[field] || "";
      });
      evening.works.push({
        workId: log.work_id,
        concertId: concert.id,
        title: log.works?.title || "",
        composerName: getComposerName(log.works),
      });
      evenings.set(key, evening);
    });
  });

  return [...evenings.values()].sort((left, right) =>
    left.date.localeCompare(right.date),
  );
}

function withoutEmpty(concert) {
  return Object.fromEntries(
    Object.entries(concert).filter(
      ([, value]) => value && (!Array.isArray(value) || value.length > 0),
    ),
  );
}

// Next list of concerts of one work.
// change: { removeId } or { concert }. A concert with an id replaces that one.
// Without an id it is added, or completes the one already saved for that day.
export function applyConcertChange(concerts, change, today = toDayKey()) {
  if (change.removeId) {
    return concerts.filter((item) => item.id !== change.removeId);
  }

  const { concert } = change;
  const sameId = concert.id && concerts.find((item) => item.id === concert.id);

  if (sameId) {
    return concerts.map((item) =>
      item === sameId ? withScheduledFlag({ ...item, ...concert }, today) : item,
    );
  }

  const sameDay =
    concert.date && concerts.find((item) => item.date === concert.date);

  if (sameDay && !concert.id) {
    return concerts.map((item) =>
      item === sameDay ? { ...concert, ...withoutEmpty(item) } : item,
    );
  }

  return [
    ...concerts,
    withScheduledFlag({ ...concert, id: concert.id || createConcertId() }, today),
  ];
}

// Changes that turn the saved evening into the edited one.
export function getEveningChanges(evening, previousWorks = []) {
  const kept = new Set(evening.works.map((work) => work.workId));
  const shared = Object.fromEntries(
    EVENING_FIELDS.map((field) => [field, (evening[field] || "").trim()]),
  );

  if (evening.vocals?.length > 0) {
    shared.vocals = evening.vocals;
  }

  return [
    ...previousWorks
      .filter((work) => !kept.has(work.workId))
      .map((work) => ({ workId: work.workId, removeId: work.concertId })),
    ...evening.works.map((work) => ({
      workId: work.workId,
      concert: { ...shared, ...(work.concertId ? { id: work.concertId } : {}) },
    })),
  ];
}
