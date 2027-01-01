import { CREDIT_NAMES } from "./eveningFields.js";

// One work can be heard at many concerts: details.heard is a list. Entries
// saved before that change hold a single object, read here as a list of one.
const LEGACY_CONCERT_ID = "first";

export const EVENING_FIELDS = ["date", "place", ...CREDIT_NAMES];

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

const getVocalKey = ({ role, name }) =>
  `${role || ""}|${(name || "").trim().toLowerCase()}`;

// Details of single works that differ from the rest of the evening stay with
// their work ("own", "ownVocals"), so editing the evening cannot mix them up.
function separateOwnDetails(evening, concerts) {
  const common = concerts.slice(1).reduce(
    (lines, concert) => {
      const keys = new Set((concert.vocals || []).map(getVocalKey));
      return lines.filter((line) => keys.has(getVocalKey(line)));
    },
    concerts[0].vocals || [],
  );
  const commonKeys = new Set(common.map(getVocalKey));

  evening.vocals = common;
  evening.works.forEach((work, index) => {
    work.ownVocals = (concerts[index].vocals || []).filter(
      (line) => !commonKeys.has(getVocalKey(line)),
    );
    work.own = Object.fromEntries(
      CREDIT_NAMES.map((field) => [field, concerts[index][field]]).filter(
        ([field, value]) => value && value !== evening[field],
      ),
    );
  });

  return evening;
}

// All works heard on the same day in the same place are one evening.
function groupEvenings(logs, isWanted) {
  const evenings = new Map();
  const concertsOf = new Map();

  logs.forEach((log) => {
    getConcerts(log).forEach((concert) => {
      if (!isWanted(concert)) {
        return;
      }

      const key = `${concert.date || concert.id}|${(concert.place || "").trim().toLowerCase()}`;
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
      concertsOf.set(key, [...(concertsOf.get(key) || []), concert]);
    });
  });

  return [...evenings.values()]
    .map((evening) => separateOwnDetails(evening, concertsOf.get(evening.id)))
    .sort((left, right) => left.date.localeCompare(right.date));
}

// Every evening of the journal, the oldest first, with its status.
export function getAllEvenings(logs, today = toDayKey()) {
  return ["attended", "toConfirm", "scheduled"]
    .flatMap((status) =>
      groupEvenings(
        logs,
        (concert) => getConcertStatus(concert, today) === status,
      ).map((evening) => ({ ...evening, status })),
    )
    .sort((left, right) => left.date.localeCompare(right.date));
}

export function getEveningsToConfirm(logs, today = toDayKey()) {
  return groupEvenings(
    logs,
    (concert) => getConcertStatus(concert, today) === "toConfirm",
  );
}

export function getSavedEvenings(logs) {
  return groupEvenings(logs, (concert) => Boolean(concert.date));
}

const normalize = (value) => (value || "").trim().toLowerCase();

// Saved evenings of the day of an imported one, the most similar first.
export function getSameDayEvenings(evening, savedEvenings) {
  const workIds = new Set(evening.works.map((work) => work.workId));
  const getScore = (saved) =>
    saved.works.filter((work) => workIds.has(work.workId)).length * 2 +
    (normalize(saved.place) === normalize(evening.place) ? 1 : 0);

  return savedEvenings
    .filter((saved) => evening.date && saved.date === evening.date)
    .sort((left, right) => getScore(right) - getScore(left));
}

// Nothing to ask: the saved evening has all the works and details.
export function isAlreadySaved(evening, saved) {
  const workIds = new Set(saved.works.map((work) => work.workId));
  const savedNames = new Set(
    [
      ...(saved.vocals || []),
      ...saved.works.flatMap((work) => work.ownVocals || []),
    ].map((line) => normalize(line.name)),
  );

  return (
    evening.works.length > 0 &&
    (evening.vocals || []).every((line) =>
      savedNames.has(normalize(line.name)),
    ) &&
    evening.works.every((work) => workIds.has(work.workId)) &&
    EVENING_FIELDS.every(
      (field) =>
        !normalize(evening[field]) ||
        normalize(evening[field]) === normalize(saved[field]),
    )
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
// With isCompletion the saved details win and only the empty ones are filled.
// Without an id it is added, or completes the one already saved for that day.
export function applyConcertChange(concerts, change, today = toDayKey()) {
  if (change.removeId) {
    return concerts.filter((item) => item.id !== change.removeId);
  }

  const { concert } = change;
  const sameId = concert.id && concerts.find((item) => item.id === concert.id);

  if (sameId) {
    return concerts.map((item) => {
      if (item !== sameId) {
        return item;
      }

      if (change.isCompletion) {
        return { ...concert, ...withoutEmpty(item) };
      }

      // Correcting a name does not mean that the concert took place.
      return change.isCorrection
        ? { ...item, ...concert }
        : withScheduledFlag({ ...item, ...concert }, today);
    });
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

  return [
    ...previousWorks
      .filter((work) => !kept.has(work.workId))
      .map((work) => ({ workId: work.workId, removeId: work.concertId })),
    ...evening.works.map((work) => ({
      workId: work.workId,
      concert: {
        ...shared,
        ...(work.own || {}),
        ...(evening.vocals?.length > 0 || work.ownVocals
          ? { vocals: [...(evening.vocals || []), ...(work.ownVocals || [])] }
          : {}),
        ...(work.concertId ? { id: work.concertId } : {}),
      },
    })),
  ];
}

// What to do with an imported evening when that day already has a saved one:
// - "update": keep the saved evening, add the missing details and works
// - "replace": the saved evening becomes the imported one
// - "both": save the imported evening next to it
export function getSameDayChanges(evening, saved, action) {
  if (action === "both") {
    return getEveningChanges({
      ...evening,
      works: evening.works.map((work) => ({
        ...work,
        concertId: createConcertId(),
      })),
    });
  }

  const concertIds = new Map(
    saved.works.map((work) => [work.workId, work.concertId]),
  );
  const works = evening.works.map((work) => ({
    ...work,
    concertId: concertIds.get(work.workId),
  }));

  if (action === "replace") {
    return getEveningChanges({ ...evening, works }, saved.works).map((change) =>
      change.concert
        ? { ...change, concert: { vocals: [], ...change.concert } }
        : change,
    );
  }

  const workIds = new Set(works.map((work) => work.workId));
  const merged = {
    ...evening,
    works: [
      ...works,
      ...saved.works.filter((work) => !workIds.has(work.workId)),
    ],
  };
  EVENING_FIELDS.forEach((field) => {
    merged[field] = saved[field] || evening[field];
  });

  return getEveningChanges(merged).map((change) => ({
    ...change,
    isCompletion: true,
  }));
}
