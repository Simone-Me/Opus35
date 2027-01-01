import { msg } from "./i18n";

export const SAME_DAY_ACTIONS = [
  {
    value: "update",
    label: msg("Update it"),
    help: msg("Keeps what you saved and adds the missing works and details."),
  },
  {
    value: "replace",
    label: msg("Replace it"),
    help: msg(
      "The saved concert becomes this one. Works that are not in this program are removed from that day, with their comments.",
    ),
  },
  {
    value: "both",
    label: msg("Keep both"),
    help: msg("Saves this as a second concert on the same day."),
  },
];
