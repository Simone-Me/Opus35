import { fold } from "./importer/normalize.js";

// "Anywhere" and the cities make three links at most.
export const MAX_CITIES = 2;

const SITE = "https://bachtrack.com";
// Bachtrack is not in Italian: that and every other language open in English.
const SITE_LANGUAGES = { fr: "/fr_FR", es: "/es_ES" };

// Our names that Bachtrack writes in another way.
const COMPOSER_SLUGS = {
  Rachmaninoff: "rachmaninov",
  Scarlatti: "domenico-scarlatti",
  Strauss: "strauss-r",
  "Strauss Jr": "strauss-ii",
};

// Names in English, French, Italian and Spanish. The English one is the one
// used in the links.
const CITIES = [
  ["Amsterdam", "Amsterdam", "Amsterdam", "Ámsterdam"],
  ["Barcelona", "Barcelone", "Barcellona", "Barcelona"],
  ["Berlin", "Berlin", "Berlino", "Berlín"],
  ["Bologna", "Bologne", "Bologna", "Bolonia"],
  ["Brussels", "Bruxelles", "Bruxelles", "Bruselas"],
  ["Budapest", "Budapest", "Budapest", "Budapest"],
  ["Copenhagen", "Copenhague", "Copenaghen", "Copenhague"],
  ["Dresden", "Dresde", "Dresda", "Dresde"],
  ["Florence", "Florence", "Firenze", "Florencia"],
  ["Geneva", "Genève", "Ginevra", "Ginebra"],
  ["Hamburg", "Hambourg", "Amburgo", "Hamburgo"],
  ["Leipzig", "Leipzig", "Lipsia", "Leipzig"],
  ["Lisbon", "Lisbonne", "Lisbona", "Lisboa"],
  ["London", "Londres", "Londra", "Londres"],
  ["Lyon", "Lyon", "Lione", "Lyon"],
  ["Madrid", "Madrid", "Madrid", "Madrid"],
  ["Milan", "Milan", "Milano", "Milán"],
  ["Munich", "Munich", "Monaco di Baviera", "Múnich"],
  ["Naples", "Naples", "Napoli", "Nápoles"],
  ["New York City", "New York", "New York", "Nueva York"],
  ["Paris", "Paris", "Parigi", "París"],
  ["Prague", "Prague", "Praga", "Praga"],
  ["Rome", "Rome", "Roma", "Roma"],
  ["Stockholm", "Stockholm", "Stoccolma", "Estocolmo"],
  ["Tokyo", "Tokyo", "Tokyo", "Tokio"],
  ["Toulouse", "Toulouse", "Tolosa", "Toulouse"],
  ["Turin", "Turin", "Torino", "Turín"],
  ["Venice", "Venise", "Venezia", "Venecia"],
  ["Vienna", "Vienne", "Vienna", "Viena"],
  ["Zurich", "Zurich", "Zurigo", "Zúrich"],
];
const CITY_LANGUAGES = ["en", "fr", "it", "es"];

const getSlug = (text) =>
  fold(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const findCity = (name) =>
  CITIES.find((names) => names.some((item) => getSlug(item) === getSlug(name)));

// The name of a city in the language of the app. Unknown ones stay as written.
export function getCityName(city, language) {
  return findCity(city)?.[CITY_LANGUAGES.indexOf(language)] || city;
}

export function getCityNames(language) {
  return CITIES.map((names) => names[CITY_LANGUAGES.indexOf(language)]).sort(
    (left, right) => left.localeCompare(right),
  );
}

// Cities are saved with the English name, once each.
export function addCity(cities, name) {
  const city = findCity(name)?.[0] || name.trim();
  const isKnown = cities.some((item) => getSlug(item) === getSlug(city));
  return !getSlug(city) || isKnown ? cities : [...cities, city];
}

export function getSavedCities(user) {
  const cities = user?.user_metadata?.cities;
  return Array.isArray(cities)
    ? cities.filter((city) => typeof city === "string").slice(0, MAX_CITIES)
    : [];
}

// Search page with the next events of a composer, anywhere or in one city.
export function getEventsUrl(composer, language, city = "") {
  // "Bach, C.P.E.": the surname alone would open another composer.
  const wanted = composer.name.includes(",")
    ? `freetext=${encodeURIComponent(composer.complete_name || composer.name)}`
    : `composer=${COMPOSER_SLUGS[composer.name] || getSlug(composer.name)}`;
  const place = city
    ? `city=${getSlug(findCity(city)?.[0] || city)};`
    : "";

  return `${SITE}${SITE_LANGUAGES[language] || ""}/search-events/${place}${wanted}`;
}
