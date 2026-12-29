import { msg } from "./i18n";
export const CATEGORIES = {
  heard: { label: msg("Attended") },
  favorite: { label: msg("Favorite") },
  bought: { label: msg("Record") },
  alert: { label: msg("Alert") },
};

export const DETAILED_CATEGORIES = ["heard", "bought"];

export const CATEGORY_ORDER = ["heard", "favorite", "bought", "alert"];

export const PROFILE_TABS = [
  { key: "all", label: msg("All") },
  { key: "heard", label: msg("Attended") },
  { key: "scheduled", label: msg("Scheduled") },
  { key: "favorite", label: msg("Favorites") },
  { key: "bought", label: msg("Records") },
  { key: "alert", label: msg("Alerts") },
  { key: "notes", label: msg("Notes") },
];
