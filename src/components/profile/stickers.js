import IconAttended from "~icons/streamline-ultimate/ticket-1";
import IconScheduled from "~icons/streamline-ultimate/calendar-3";
import IconRecord from "~icons/streamline-ultimate/vinyl-record-player";
import IconFavorite from "~icons/streamline-ultimate/rating-star-ribbon";
import IconWishlist from "~icons/streamline-ultimate/flag";
import { getConcerts, getConcertStatus } from "../../lib/concerts";
import { msg } from "../../lib/i18n";
import { getRecords } from "../../lib/records";

// One symbol for each thing a work can be, in the order they are shown.
export const STICKERS = [
  { key: "heard", label: msg("Attended"), Icon: IconAttended },
  { key: "scheduled", label: msg("Scheduled"), Icon: IconScheduled },
  { key: "bought", label: msg("Records"), Icon: IconRecord },
  { key: "favorite", label: msg("Favorites"), Icon: IconFavorite },
  { key: "alert", label: msg("Wishlist"), Icon: IconWishlist },
];

// How many of each, e.g. { heard: 2, scheduled: 0, bought: 1, ... }
export function countStickers(log) {
  const concerts = getConcerts(log);
  const heard = concerts.filter(
    (concert) => getConcertStatus(concert) === "attended",
  ).length;
  const has = (category) => (log.categories.includes(category) ? 1 : 0);

  return {
    heard,
    scheduled: concerts.length - heard,
    bought: getRecords(log).length,
    favorite: has("favorite"),
    alert: has("alert"),
  };
}
