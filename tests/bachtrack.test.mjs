import test from "node:test";
import assert from "node:assert/strict";
import { addCity, getCityName, getEventsUrl } from "../src/lib/bachtrack.js";

test("links open the composer, in the city and language of the user", () => {
  const url = (name, ...rest) => getEventsUrl({ name }, ...rest);

  assert.equal(
    url("Dvořák", "it"),
    "https://bachtrack.com/search-events/composer=dvorak",
  );
  assert.equal(
    url("Vaughan Williams", "fr", "New York City"),
    "https://bachtrack.com/fr_FR/search-events/city=new-york-city;composer=vaughan-williams",
  );
  assert.match(url("Strauss", "en"), /composer=strauss-r$/);
  assert.match(
    getEventsUrl(
      { name: "Bach, C.P.E.", complete_name: "Carl Philipp Emanuel Bach" },
      "en",
    ),
    /freetext=Carl%20Philipp%20Emanuel%20Bach$/,
  );
});

test("a city is the same in every language", () => {
  assert.deepEqual(addCity([], "milano"), ["Milan"]);
  assert.deepEqual(addCity(["Milan"], "Milán"), ["Milan"]);
  assert.deepEqual(addCity(["Milan"], " Massy "), ["Milan", "Massy"]);
  assert.deepEqual(addCity([], "  "), []);
  assert.equal(getCityName("Milan", "it"), "Milano");
  assert.equal(getCityName("Massy", "it"), "Massy");
});
