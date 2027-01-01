import test from "node:test";
import assert from "node:assert/strict";
import { filterSuggestions, getSuggestions } from "../src/lib/suggestions.js";

const log = (heard, bought) => ({
  categories: [heard && "heard", bought && "bought"].filter(Boolean),
  details: { heard, bought },
});

test("names of the journal are grouped by field, the most used first", () => {
  const names = getSuggestions([
    log([
      {
        id: "1",
        place: "Opéra Bastille",
        conductor: "Klaus Mäkelä",
        vocals: [{ role: "Piano", name: "Yuja Wang, Martha Argerich" }],
      },
      { id: "2", place: "Philharmonie de Paris" },
    ]),
    log(
      [{ id: "3", place: "philharmonie de paris", orchestra: "Berlin, Radio" }],
      [{ id: "4", conductor: "Claudio Abbado" }],
    ),
  ]);

  assert.deepEqual(names.place, ["Philharmonie de Paris", "Opéra Bastille"]);
  assert.deepEqual(names.conductor, ["Claudio Abbado", "Klaus Mäkelä"]);
  assert.deepEqual(names.vocals, ["Martha Argerich", "Yuja Wang"]);
  assert.deepEqual(names.orchestra, ["Berlin, Radio"]);
  assert.deepEqual(names.company, []);
});

test("typing filters the names and offers an unknown one as new", () => {
  const names = ["Opéra Bastille", "Opéra de Massy"];

  assert.deepEqual(filterSuggestions(names, ""), { matches: names, newName: "" });
  assert.deepEqual(filterSuggestions(names, "opera b"), {
    matches: ["Opéra Bastille"],
    newName: "opera b",
  });
  assert.equal(filterSuggestions(names, "opera bastille ").newName, "");
  assert.deepEqual(filterSuggestions(names, " La Scala "), {
    matches: [],
    newName: "La Scala",
  });
});
