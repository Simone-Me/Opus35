import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyConcertChange,
  getConcertStatus,
  getEveningChanges,
  getEveningsToConfirm,
  getSameDayChanges,
  getSameDayEvenings,
  getSavedEvenings,
  isAlreadySaved,
  withScheduledFlag,
} from "../src/lib/concerts.js";

const TODAY = "2026-12-29";

test("a concert is scheduled until its day has passed, then asks", () => {
  const saved = withScheduledFlag({ date: "2027-01-10" }, TODAY);

  assert.equal(saved.scheduled, true);
  assert.equal(getConcertStatus(saved, TODAY), "scheduled");
  assert.equal(getConcertStatus(saved, "2027-01-10"), "scheduled");
  assert.equal(getConcertStatus(saved, "2027-01-11"), "toConfirm");
  // Saving it again after the day confirms it.
  assert.equal(
    getConcertStatus(withScheduledFlag(saved, "2027-01-11"), "2027-01-11"),
    "attended",
  );
});

test("past concerts and concerts without a date are attended", () => {
  assert.equal(getConcertStatus({ date: "2020-01-01" }, TODAY), "attended");
  assert.equal(getConcertStatus({}, TODAY), "attended");
  assert.deepEqual(withScheduledFlag({ date: TODAY }, TODAY), { date: TODAY });
});

test("works of one evening are asked about together", () => {
  const log = (workId, concert) => ({
    work_id: workId,
    categories: ["heard"],
    details: { heard: [concert] },
    works: { title: workId, composers: { name: "X" } },
  });
  const passed = { id: "a", date: "2026-12-20", scheduled: true };
  const evenings = getEveningsToConfirm(
    [
      log("one", { ...passed, place: "Hall" }),
      log("two", { ...passed, place: "hall ", conductor: "Y" }),
      log("future", { ...passed, date: "2027-02-01" }),
      log("done", { date: "2026-12-20" }),
    ],
    TODAY,
  );

  assert.equal(evenings.length, 1);
  assert.equal(evenings[0].works.length, 2);
  assert.equal(evenings[0].conductor, "Y");
});

test("importing a concert twice does not duplicate or overwrite it", () => {
  const existing = [{ id: "a", date: "2026-01-01", place: "Mine", comment: "Great" }];
  const next = applyConcertChange(
    existing,
    { concert: { date: "2026-01-01", place: "Other", conductor: "Y" } },
    TODAY,
  );

  assert.deepEqual(next, [
    { id: "a", date: "2026-01-01", place: "Mine", conductor: "Y", comment: "Great" },
  ]);
});

test("correcting an evening keeps comments, removes and adds works", () => {
  const changes = getEveningChanges(
    {
      date: "2026-12-20",
      place: " New hall ",
      works: [{ workId: "one", concertId: "a" }, { workId: "three" }],
    },
    [{ workId: "one", concertId: "a" }, { workId: "two", concertId: "b" }],
  );

  assert.deepEqual(changes.map((change) => change.workId), ["two", "one", "three"]);
  assert.equal(changes[0].removeId, "b");

  const [saved] = applyConcertChange(
    [{ id: "a", date: "2026-12-20", scheduled: true, comment: "Mine" }],
    changes[1],
    TODAY,
  );
  assert.equal(saved.comment, "Mine");
  assert.equal(saved.place, "New hall");
  assert.equal(saved.scheduled, undefined);
});

const savedLogs = [
  {
    work_id: "one",
    categories: ["heard"],
    details: {
      heard: [{ id: "a", date: "2026-01-01", place: "Mine", comment: "Great", vocals: [{ name: "Z" }] }],
    },
    works: { title: "One", composers: { name: "X" } },
  },
  {
    work_id: "two",
    categories: ["heard"],
    details: { heard: [{ id: "b", date: "2026-01-01", place: "Mine" }] },
    works: { title: "Two", composers: { name: "X" } },
  },
];

// Concerts of each work after saving an imported evening.
function importOn(action, evening) {
  const [saved] = getSameDayEvenings(evening, getSavedEvenings(savedLogs));
  const result = Object.fromEntries(
    savedLogs.map((log) => [log.work_id, log.details.heard]),
  );
  getSameDayChanges(evening, saved, action).forEach((change) => {
    result[change.workId] = applyConcertChange(
      result[change.workId] || [],
      change,
      TODAY,
    );
  });
  return result;
}

const imported = {
  date: "2026-01-01",
  place: "Other",
  conductor: "Y",
  vocals: [],
  works: [{ workId: "one" }, { workId: "three" }],
};

test("same day, update: saved details win, missing ones and works are added", () => {
  const { one, two, three } = importOn("update", imported);

  assert.equal(one.length, 1);
  assert.equal(one[0].place, "Mine");
  assert.equal(one[0].conductor, "Y");
  assert.equal(one[0].comment, "Great");
  assert.equal(one[0].vocals.length, 1);
  assert.equal(two[0].conductor, "Y");
  assert.equal(three[0].place, "Mine");
});

test("same day, replace: the saved evening becomes the imported one", () => {
  const { one, two, three } = importOn("replace", imported);

  assert.equal(one.length, 1);
  assert.equal(one[0].id, "a");
  assert.equal(one[0].place, "Other");
  assert.equal(one[0].comment, "Great");
  assert.deepEqual(one[0].vocals, []);
  assert.deepEqual(two, []);
  assert.equal(three[0].place, "Other");
});

test("same day, keep both: nothing saved is touched", () => {
  const { one, two, three } = importOn("both", imported);

  assert.deepEqual(one[0], savedLogs[0].details.heard[0]);
  assert.equal(one.length, 2);
  assert.equal(one[1].place, "Other");
  assert.equal(two.length, 1);
  assert.equal(three.length, 1);
});

test("an identical evening is not asked about, another program is", () => {
  const [saved] = getSavedEvenings(savedLogs);

  assert.equal(isAlreadySaved({ date: saved.date, place: " mine ", works: [{ workId: "one" }] }, saved), true);
  assert.equal(isAlreadySaved({ date: saved.date, conductor: "Y", works: [{ workId: "one" }] }, saved), false);
  assert.equal(isAlreadySaved(imported, saved), false);
  const withSoloist = { ...saved, vocals: [{ role: "Piano", name: "New" }] };
  assert.equal(isAlreadySaved(withSoloist, saved), false);
  assert.equal(isAlreadySaved(withSoloist, withSoloist), true);
  assert.equal(getSameDayEvenings({ ...imported, date: "2026-01-02" }, [saved]).length, 0);
});
