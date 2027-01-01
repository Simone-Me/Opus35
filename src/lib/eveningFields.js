import { msg } from "./i18n.js";

// Who made an evening, besides its singers and soloists. Every form, the
// importer, the list of artists and the CSV export read this list.
export const MUSIC_FIELDS = [
  { name: "orchestra", label: msg("Orchestra"), isGroup: true },
  { name: "conductor", label: msg("Conductor") },
];

export const STAGING_FIELDS = [
  { name: "stageDirector", label: msg("Stage director") },
  { name: "choreographer", label: msg("Choreographer") },
  { name: "company", label: msg("Dance company"), isGroup: true },
  { name: "setDesigner", label: msg("Set designer") },
  { name: "costumeDesigner", label: msg("Costume designer") },
  { name: "lightingDesigner", label: msg("Lighting designer") },
];

export const CREDIT_FIELDS = [...MUSIC_FIELDS, ...STAGING_FIELDS];
export const CREDIT_NAMES = CREDIT_FIELDS.map((field) => field.name);

// Values saved in the journal: translate them only when shown.
export const SOLOIST_ROLES = [
  msg("Choir"),
  msg("Solo"),
  msg("Soprano"),
  msg("Mezzo-soprano"),
  msg("Alto"),
  msg("Tenor"),
  msg("Baritone"),
  msg("Bass"),
  msg("Countertenor"),
  msg("Piano"),
  msg("Violin"),
  msg("Viola"),
  msg("Cello"),
  msg("Flute"),
  msg("Clarinet"),
  msg("Oboe"),
  msg("Bassoon"),
  msg("Horn"),
  msg("Trumpet"),
  msg("Harp"),
  msg("Guitar"),
  msg("Organ"),
  msg("Harpsichord"),
  msg("Percussion"),
  msg("Dancer"),
  msg("Other"),
];
