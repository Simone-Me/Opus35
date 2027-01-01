import { msg } from "./i18n.js";

// What the person is adding. It decides how a text is read and where its works
// are saved.
export const IMPORT_KINDS = [
  {
    value: "concert",
    category: "heard",
    label: msg("Concerts attended or booked"),
    help: msg("Each concert needs its date. Future ones are saved as scheduled."),
  },
  {
    value: "vinyl",
    category: "bought",
    format: "Vinyl",
    label: msg("Vinyl records"),
    help: msg("One record per line, or a photo of the cover."),
  },
  {
    value: "cd",
    category: "bought",
    format: "CD",
    label: msg("CDs"),
    help: msg("One record per line, or a photo of the cover."),
  },
  {
    value: "wishlist",
    category: "alert",
    label: msg("Music that interests me or to see"),
    help: msg("No date needed: the works go to your wishlist."),
  },
];

export function getImportKind(value) {
  return IMPORT_KINDS.find((kind) => kind.value === value);
}
