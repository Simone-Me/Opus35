// One work can be heard at many concerts: details.heard is a list. Entries
// saved before that change hold a single object, read here as a list of one.
const LEGACY_CONCERT_ID = "first";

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
