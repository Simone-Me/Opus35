import { msg } from "./i18n";
export const CATEGORIES = {
  heard: { label: msg("Attended") },
  favorite: { label: msg("Favorite") },
  bought: { label: msg("Record") },
  alert: { label: msg("Wishlist") },
};

export const DETAILED_CATEGORIES = ["heard", "bought"];

export const CATEGORY_ORDER = ["heard", "favorite", "bought", "alert"];

export const PROFILE_TABS = [
  { key: "works", label: msg("Works") },
  { key: "evenings", label: msg("Evenings") },
  { key: "artists", label: msg("Artists") },
  { key: "notes", label: msg("Notes") },
];
