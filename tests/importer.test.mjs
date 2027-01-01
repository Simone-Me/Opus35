import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createMatcher } from "../src/lib/importer/matcher.js";
import { parseConcerts, parseItems } from "../src/lib/importer/parser.js";

const TODAY = "2026-12-29";
const catalog = JSON.parse(
  readFileSync(new URL("./catalog.json", import.meta.url), "utf8"),
);
const matcher = createMatcher(
  catalog.flatMap(({ name, complete_name, works }) =>
    works.map(([title, genre, popularity]) => ({
      id: `${name}/${title}`,
      title,
      genre,
      popularity,
      composer: { id: name, name, complete_name },
    })),
  ),
);

function parse(text) {
  return parseConcerts(text, matcher, TODAY).map((event) => ({
    ...event,
    titles: event.works.map((work) => `${work.composerName}: ${work.title.split(",")[0].trim()}`),
  }));
}

test("French season with a program per evening", () => {
  const [first, second, third, ...others] = parse(`Saison 2026-2027
Mercredi 13 et jeudi 14 janvier 2027 — 20h
Grande salle Pierre Boulez - Philharmonie de Paris
Orchestre de Paris
Klaus Mäkelä, direction
Lisa Batiashvili, violon
Jean Sibelius
Concerto pour violon
Gustav Mahler
Symphonie n° 5 en ut dièse mineur
Samedi 6 mars 2027 — 20h30
Philharmonie de Paris
Les Siècles
Igor Stravinski
Le Sacre du printemps
L'Oiseau de feu
Claude Debussy : Prélude à l'après-midi d'un faune
Vendredi 9 avril
Opéra Bastille
Giacomo Puccini
Tosca
Direction musicale : Oksana Lyniv
Mise en scène : Pierre Audi
Saioa Hernández, soprano`);

  assert.equal(others.length, 0);
  assert.deepEqual(first.dateOptions, ["2027-01-13", "2027-01-14"]);
  assert.equal(first.place, "Philharmonie de Paris");
  assert.equal(first.orchestra, "Orchestre de Paris");
  assert.equal(first.conductor, "Klaus Mäkelä");
  assert.deepEqual(first.vocals, [{ role: "Violin", name: "Lisa Batiashvili" }]);
  assert.deepEqual(first.titles, [
    "Sibelius: Violin Concerto in D minor",
    "Mahler: Symphony no. 5 in C sharp minor",
  ]);
  assert.deepEqual(second.titles, [
    "Stravinsky: The Rite of Spring",
    "Stravinsky: The Firebird",
    "Debussy: Prélude à l'après-midi d'un faune",
  ]);
  // The year comes from "Saison 2026-2027".
  assert.equal(third.date, "2027-04-09");
  assert.equal(third.isYearGuessed, false);
  assert.equal(third.conductor, "Oksana Lyniv");
  assert.equal(third.stageDirector, "Pierre Audi");
  assert.deepEqual(third.vocals, [{ role: "Soprano", name: "Saioa Hernández" }]);
});

test("Italian and Spanish programs", () => {
  const [milan, opera, madrid] = parse(`12 febbraio 2027 ore 20
Teatro alla Scala
Filarmonica della Scala, direttore Riccardo Chailly
Beethoven: Sinfonia n. 7 in la maggiore op. 92
Čajkovskij: Concerto per pianoforte e orchestra n. 1
20 febbraio 2027
Teatro alla Scala
Il flauto magico
regia: Peter Stein
Sábado, 13 de marzo de 2027
Auditorio Nacional de Música
Orquesta Nacional de España
David Afkham, director
F. Mendelssohn: Concierto para violín en mi menor, op. 64
W. A. Mozart: Réquiem, K. 626`);

  assert.equal(milan.conductor, "Riccardo Chailly");
  assert.deepEqual(milan.titles, [
    "Beethoven: Symphony no. 7 in A major",
    "Tchaikovsky: Piano Concerto no. 1 in B flat minor",
  ]);
  assert.deepEqual(opera.titles, ["Mozart: The Magic Flute"]);
  assert.equal(opera.stageDirector, "Peter Stein");
  assert.equal(madrid.date, "2027-03-13");
  assert.deepEqual(madrid.titles, [
    "Mendelssohn: Violin Concerto in E minor",
    "Mozart: Requiem in D minor",
  ]);
});

test("personal list with one concert per line", () => {
  const events = parse(`14/11/2025 - Mahler, Symphonie n° 5 - Philharmonie de Paris - Orchestre de Paris, dir. Klaus Mäkelä
10/01/2026 - La Traviata - Opéra Garnier
11/02/2026 - Brahms: Violin Concerto, Dvořák: Symphony No. 9 "From the New World" - Berliner Philharmoniker, conductor Kirill Petrenko`);

  assert.deepEqual(events.map((event) => event.date), [
    "2025-11-14", "2026-01-10", "2026-02-11",
  ]);
  assert.equal(events[0].orchestra, "Orchestre de Paris");
  assert.equal(events[0].conductor, "Klaus Mäkelä");
  assert.deepEqual(events[1].titles, ["Verdi: La traviata"]);
  assert.equal(events[2].titles.length, 2);
});

test("spreadsheet rows of one evening become one concert", () => {
  const events = parse(`Date;Lieu;Compositeur;Œuvre;Orchestre;Chef
2024-03-01;Philharmonie de Paris;Ravel;Boléro;Orchestre national de France;Cristian Măcelaru
2024-03-01;Philharmonie de Paris;Debussy;La Mer;Orchestre national de France;Cristian Măcelaru
15/06/2024;Radio France;Chostakovitch;Symphonie n°10;;`);

  assert.equal(events.length, 2);
  assert.deepEqual(events[0].titles, ["Ravel: Boléro", "Debussy: La Mer"]);
  assert.deepEqual(events[1].titles, ["Shostakovich: Symphony no. 10 in E minor"]);
});

test("calendar export", () => {
  const [event] = parse(`BEGIN:VCALENDAR
BEGIN:VEVENT
DTSTART;TZID=Europe/Paris:20270305T200000
SUMMARY:Mahler\\, Symphonie n°2
LOCATION:Philharmonie de Paris\\, 221 avenue Jean-Jaurès
DESCRIPTION:Orchestre de Paris\\nEsa-Pekka Salonen\\, direction
END:VEVENT
END:VCALENDAR`);

  assert.equal(event.date, "2027-03-05");
  assert.equal(event.place, "Philharmonie de Paris");
  assert.equal(event.conductor, "Esa-Pekka Salonen");
});

test("program booklet: movements and life dates are not works", () => {
  const events = parse(`PHILHARMONIE DE PARIS
SAMEDI 14 NOVEMBRE 2026 – 20H30
WOLFGANG AMADEUS MOZART (1756-1791)
Concerto pour piano n° 20 en ré mineur K. 466
I. Allegro
II. Romance
III. Rondo. Allegro assai
ANTON BRUCKNER (1824-1896)
Symphonie n° 7 en mi majeur
Daniel Harding, direction
Bruckner est né le 4 septembre 1824 à Ansfelden`);

  assert.equal(events.length, 1);
  assert.equal(events[0].works.length, 2);
  assert.equal(events[0].unknown.length, 0);
});

test("month headings, dates below the program, and dates without a year", () => {
  assert.deepEqual(
    parse(`MARCH 2027
Fri 12
Shostakovich Symphony No. 5
Sat 13
Bach Goldberg Variations`).map((event) => event.date),
    ["2027-03-12", "2027-03-13"],
  );

  assert.deepEqual(
    parse(`Verdi
Aida
12 mai 2027
Wagner
Tristan und Isolde
20 mai 2027`).map((event) => [event.date, event.titles[0]]),
    [["2027-05-12", "Verdi: Aida"], ["2027-05-20", "Wagner: Tristan und Isolde"]],
  );

  const [guessed] = parse("Lundi 18 janvier\nBeethoven Quatuor op. 131");
  assert.equal(guessed.date, "2027-01-18");
  assert.equal(guessed.isYearGuessed, true);
});

test("doubtful works are marked and unread names are reported", () => {
  const [event] = parse(`2026-10-10
Salle Gaveau
Ravel: Concerto en sol
Mozart: Symphonie n° 40, Requiem
Max Richter: Recomposed
Sibelius`);

  assert.equal(event.works.find((work) => work.composerName === "Ravel").isSure, false);
  assert.equal(event.works.length, 3);
  assert.deepEqual(event.unknown.map((item) => item.text), [
    "Max Richter: Recomposed",
    "Jean Sibelius",
  ]);
});

test("text without concerts gives nothing", () => {
  assert.deepEqual(parse("hello world"), []);
});

test("one-line lists: names without a label are guessed and flagged", () => {
  const [first, second, third] = parseConcerts(
    `12/03/2024 – Lyon – Puccini: Tosca
03/06/2024 – Philharmonie de Paris – Mahler, Symphonie n° 2 – Klaus Mäkelä
05/06/2024 – Philharmonie de Paris – Mahler, Symphonie n° 1 – dir. Klaus Mäkelä`,
    matcher,
    "2026-12-29",
  );

  assert.equal(first.place, "Lyon");
  assert.equal(first.isNameGuessed, true);
  assert.equal(second.place, "Philharmonie de Paris");
  assert.equal(second.conductor, "Klaus Mäkelä");
  assert.equal(second.isNameGuessed, true);
  assert.equal(third.conductor, "Klaus Mäkelä");
  assert.equal(third.isNameGuessed, false);
});

test("exact catalog titles in a table give that work only", () => {
  const titles = (composer, work) =>
    parse(`Date;Composer;Work\n2025-01-25;${composer};${work}`).flatMap((event) => event.titles);

  // "WWV 86" is shared by the four operas of the Ring.
  assert.deepEqual(titles("Wagner", "Das Rheingold, WWV 86a"), ["Wagner: Das Rheingold"]);
  assert.deepEqual(titles("Richard Wagner", "Die Walküre, WWV 86b"), ["Wagner: Die Walküre"]);
});

test("staging credits and soloists", () => {
  const [event] = parse(`Vendredi 9 avril 2027
Opéra Bastille
Giacomo Puccini : Tosca
Direction musicale : Oksana Lyniv
Mise en scène : Pierre Audi
Décors et costumes : Christof Hetzer
Lumières : Jean Kalman
Chorégraphie : Crystal Pite
Ballet de l'Opéra national de Paris
Yuja Wang, piano`);

  assert.equal(event.place, "Opéra Bastille");
  assert.equal(event.conductor, "Oksana Lyniv");
  assert.equal(event.stageDirector, "Pierre Audi");
  assert.equal(event.setDesigner, "Christof Hetzer");
  assert.equal(event.costumeDesigner, "Christof Hetzer");
  assert.equal(event.lightingDesigner, "Jean Kalman");
  assert.equal(event.choreographer, "Crystal Pite");
  assert.equal(event.company, "Ballet de l'Opéra national de Paris");
  assert.deepEqual(event.vocals, [{ role: "Piano", name: "Yuja Wang" }]);
});

test("columns for staging and soloists, and titles the catalog does not have", () => {
  const [event, ...others] = parse(`Date;Place;Stage director;Choreographer;Set designer;Costume designer;Lighting designer;Dance company;Soloists;Composer;Work
2026-02-12;Palais Garnier;;John Cranko;Jürgen Rose;;;Ballet X;"Yuja Wang (piano), Accentus (Choir)";Nobody Known;Some Ballet
2026-02-12;Palais Garnier;;John Cranko;;;;;"Yuja Wang (piano)";Puccini;Tosca`);

  assert.equal(others.length, 0);
  assert.equal(event.choreographer, "John Cranko");
  assert.equal(event.setDesigner, "Jürgen Rose");
  assert.equal(event.company, "Ballet X");
  assert.deepEqual(event.vocals, [
    { role: "Piano", name: "Yuja Wang" },
    { role: "Choir", name: "Accentus" },
  ]);
  assert.deepEqual(event.titles, ["Puccini: Tosca"]);
  assert.deepEqual(event.unknown, [
    { text: "Nobody Known: Some Ballet", composerName: "Nobody Known", title: "Some Ballet" },
  ]);
});

test("records and music lists need no date", () => {
  const list = parseItems(
    `Puccini: Tosca - Maria Callas
Somebody Unknown: Some Title
Mahler: Symphony no. 5`,
    matcher,
    TODAY,
  );
  assert.equal(list.length, 3);

  const [conducted, unknown] = parseItems(
    `Mahler - Symphony no. 5, Bernstein
Tan Dun - Crouching Tiger Concerto`,
    matcher,
    TODAY,
  );
  assert.equal(conducted.works.length, 1);
  assert.equal(conducted.works[0].composerName, "Mahler");
  assert.equal(conducted.unknown.length, 0);
  assert.equal(unknown.unknown[0].composerName, "Tan Dun");
  assert.equal(unknown.unknown[0].title, "Crouching Tiger Concerto");

  const [cover, ...others] = parseItems(
    `Gustav Mahler
Symphonie n° 5
Berliner Philharmoniker
Claudio Abbado, direction`,
    matcher,
    TODAY,
  );
  assert.equal(others.length, 0);
  assert.equal(cover.works.length, 1);
  assert.equal(cover.orchestra, "Berliner Philharmoniker");
  assert.equal(cover.conductor, "Claudio Abbado");

  const [row] = parseItems(
    `Format;Composer;Work;Conductor
Vinyl;Puccini;Tosca;Herbert von Karajan`,
    matcher,
    TODAY,
  );
  assert.equal(row.format, "Vinyl");
  assert.equal(row.conductor, "Herbert von Karajan");
  assert.equal(row.works.length, 1);
});
