import { cloneElement } from "react";

// The English text is the key: t("Search composer"). Every other language has
// one file in src/locales with the same keys. A missing entry shows English,
// and `npm run i18n:check` lists it.
export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "fr", label: "Français" },
  { code: "it", label: "Italiano" },
  { code: "es", label: "Español" },
];

const DICTIONARIES = {
  fr: () => import("../locales/fr.json"),
  it: () => import("../locales/it.json"),
  es: () => import("../locales/es.json"),
};
const STORAGE_KEY = "opus35-language";

let language = "en";
let dictionary = {};
const listeners = new Set();

function readSavedLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

// The language chosen by the user, or else the first one of the device that
// the app knows.
export function detectLanguage() {
  return (
    [readSavedLanguage(), ...(navigator.languages || [navigator.language])]
      .map((code) => (code || "").slice(0, 2).toLowerCase())
      .find((code) => LANGUAGES.some((item) => item.code === code)) || "en"
  );
}

export async function setLanguage(code, { save = false } = {}) {
  dictionary = DICTIONARIES[code] ? (await DICTIONARIES[code]()).default : {};
  language = code;
  document.documentElement.lang = code;

  if (save) {
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Private windows: the choice lasts until the page closes.
    }
  }

  listeners.forEach((listener) => listener());
}

export function getLanguage() {
  return language;
}

export function subscribeToLanguage(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Marks a text defined outside of a component, translated later with t().
export function msg(text) {
  return text;
}

export function t(text, values = {}) {
  return (dictionary[text] ?? text).replace(/\{(\w+)\}/g, (match, name) =>
    name in values ? String(values[name]) : match,
  );
}

// Text with elements inside, written as <name>...</name>. "elements" has one
// element for each name.
export function tRich(text, elements, values) {
  return t(text, values)
    .split(/(<(\w+)>.*?<\/\2>)/g)
    .reduce((parts, part, index) => {
      if (index % 3 === 2) {
        return parts;
      }

      const match = part.match(/^<(\w+)>(.*)<\/\1>$/);
      return [
        ...parts,
        match
          ? cloneElement(elements[match[1]], { key: index }, match[2])
          : part,
      ];
    }, []);
}

// "2027-03-05" or a timestamp, written the way the language writes dates.
export function formatDay(value) {
  if (!value) {
    return "";
  }

  const isDay = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(isDay ? `${value}T00:00:00` : value);

  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(date);
}
