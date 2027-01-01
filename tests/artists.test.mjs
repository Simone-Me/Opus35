import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getArtists,
  getRenameChanges,
  getSimilarArtists,
} from "../src/lib/artists.js";
import {
  applyConcertChange,
  getAllEvenings,
  getEveningChanges,
} from "../src/lib/concerts.js";
import { addRecord, getRecords } from "../src/lib/records.js";

const TODAY = "2027-01-01";
const log = (workId, heard) => ({
  work_id: workId,
  categories: ["heard"],
  details: { heard },
  works: { title: workId, composers: { name: "X" } },
});
const logs = [
  log("one", [
    { id: "a", date: "2026-01-01", place: "P", orchestra: "Orchestre de Paris", conductor: "Klaus Mäkelä", vocals: [{ role: "Piano", name: "Yuja Wang (piano)" }] },
    { id: "b", date: "2026-02-01", place: "P", conductor: "K. Mäkelä" },
  ]),
  log("two", [
    { id: "a", date: "2026-01-01", place: "P", orchestra: "Orchestre de Paris", conductor: "klaus makela", vocals: [{ role: "Soprano", name: "Lise Davidsen" }] },
  ]),
  log("three", [
    { id: "c", date: "2027-02-01", place: "P", conductor: "K. Mäkelä", choreographer: "Crystal Pite", scheduled: true },
  ]),
];

test("artists are grouped with their evenings", () => {
  const artists = getArtists(getAllEvenings(logs, TODAY));
  const find = (name) => artists.find((artist) => artist.name === name);

  assert.equal(find("Orchestre de Paris").evenings.length, 1);
  assert.equal(find("Klaus Mäkelä").evenings.length, 1);
  assert.equal(find("K. Mäkelä").evenings.length, 2);
  assert.deepEqual(find("Yuja Wang").roles, ["Piano"]);
  assert.deepEqual(find("Lise Davidsen").roles, ["Soprano"]);
  assert.deepEqual(find("Crystal Pite").roles, ["Choreographer"]);
});

test("two spellings are proposed as one artist and joined everywhere", () => {
  const artists = getArtists(getAllEvenings(logs, TODAY));
  const pairs = getSimilarArtists(artists);

  assert.deepEqual(
    pairs.map((pair) => pair.map((artist) => artist.name)),
    [["Klaus Mäkelä", "K. Mäkelä"]],
  );

  const changes = getRenameChanges(logs, pairs[0][1], "Klaus Mäkelä");
  assert.equal(changes.length, 2);
  const [saved] = applyConcertChange(
    logs[2].details.heard,
    changes.find((change) => change.workId === "three"),
    "2027-03-01",
  );
  assert.equal(saved.conductor, "Klaus Mäkelä");
  assert.equal(saved.scheduled, true);
});

test("editing an evening keeps what belongs to one work only", () => {
  const evening = getAllEvenings(logs, TODAY)[0];
  const changes = getEveningChanges({ ...evening, lightingDesigner: "L" }, evening.works);

  assert.equal(changes[0].concert.vocals[0].name, "Yuja Wang (piano)");
  assert.equal(changes[1].concert.vocals[0].name, "Lise Davidsen");
  assert.equal(changes[1].concert.lightingDesigner, "L");
});

test("a work can be on vinyl and on CD", () => {
  const old = { categories: ["bought"], details: { bought: { conductor: "A" } } };
  const records = addRecord(getRecords(old), { format: "CD", conductor: "A" });

  assert.equal(records.length, 2);
  assert.equal(addRecord(records, { format: "CD", conductor: "a " }).length, 2);
});
