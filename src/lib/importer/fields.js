import { fold } from "./normalize.js";

const NAME_WORD = "(?:\\p{Lu}\\.(?:-?\\p{Lu}\\.)*|\\p{Lu}[\\p{L}'’-]*)";
const NAME = `${NAME_WORD}(?:\\s+(?:(?:de|di|da|del|della|van|von|der|la|le|el|y)\\s+)*${NAME_WORD})+`;

const CONDUCTOR =
  "direction musicale|direzione musicale|direccion musical|musikalische leitung|music director|chef d'orchestre|cheffe d'orchestre|direttore d'orchestra|direttrice d'orchestra|director de orquesta|conducted by|conductor|dirige par|diretta da|diretto da|dirigido por|dirigida por|direction|direzione|direttore|direttrice|direccion|director musical|directora|director|dirigent|dirigentin|leitung|chef|dir\\.";
const STAGE_DIRECTOR =
  "mise en scene|metteur en scene|metteuse en scene|regia|regista|stage director|stage direction|directed by|direccion de escena|direccion escenica|director de escena|puesta en escena|inszenierung|regie";
const STAGING_ROLES = [
  [
    "choreographer",
    "choregraphie|choregraphe|choreographie|choreografie|choreograf|choreographed by|choreography|choreographer|coreografia|coreografo|coreografa",
  ],
  [
    "setDesigner",
    "scenographie|scenographe|scenografia|scenografo|scenografa|escenografia|escenografo|escenografa|decors|decor|scene|scenes|set design|set designer|stage design|sets|set|buhnenbild|buhne",
  ],
  [
    "costumeDesigner",
    "costumes|costume|costumi|costumista|costume design|costume designer|costumier|vestuario|kostume|kostum",
  ],
  [
    "lightingDesigner",
    "lumieres|lumiere|luci|lighting design|lighting designer|light design|lighting|lights|iluminacion|licht",
  ],
  ["stageDirector", STAGE_DIRECTOR],
];
// Words that also mean something else are credits only before a colon or next
// to other credits.
const LOOSE_WORDS = /^(?:scenes?|sets?|lights|licht|decor|costume)$/;
const ROLE_SEPARATOR = /\s*(?:[,&/+]|\bet\b|\band\b|\be\b|\by\b|\bund\b)\s*/;

const SOLOIST_WORDS = [
  ["Mezzo-soprano", "mezzo-soprano|mezzosoprano|mezzo soprano|mezzo"],
  ["Soprano", "soprano|sopran"],
  ["Countertenor", "contre-tenor|controtenore|contratenor|countertenor|counter-tenor"],
  ["Tenor", "tenor|tenore"],
  ["Baritone", "bariton|baryton|baritono|baritone|bass-baritone|baryton-basse|basso-baritono|bajo-baritono"],
  ["Bass", "basse|basso|bajo|bass"],
  ["Alto", "contralto|alto"],
  ["Piano", "piano|pianoforte|klavier"],
  ["Violin", "violon|violino|violin|violine"],
  ["Viola", "viola|bratsche"],
  ["Cello", "violoncelle|violoncello|violonchelo|cello"],
  ["Flute", "flute|flauto|flauta|flote"],
  ["Clarinet", "clarinette|clarinetto|clarinet|clarinete|klarinette"],
  ["Oboe", "hautbois|oboe"],
  ["Bassoon", "basson|fagotto|bassoon|fagot|fagott"],
  ["Horn", "cor|corno|horn|trompa"],
  ["Trumpet", "trompette|tromba|trumpet|trompeta|trompete"],
  ["Harp", "harpe|arpa|harp|harfe"],
  ["Guitar", "guitare|chitarra|guitar|guitarra|gitarre"],
  ["Organ", "orgue|organo|organ|orgel"],
  ["Harpsichord", "clavecin|clavicembalo|harpsichord|clave|cembalo"],
  ["Percussion", "percussions|percussioni|percussion|percusion|schlagzeug"],
  [
    "Dancer",
    "danseur|danseuse|danseur etoile|danseuse etoile|ballerino|ballerina|dancer|bailarin|bailarina|tanzer|tanzerin",
  ],
];

const CHOIR =
  /^(?:grand |jeune |gran |piccolo )?(?:choeurs?|coro|coros|choir|chorus|chor|maitrise|orfeon|choeur)\b|\b(?:choir|chorus|singers|chor|kammerchor|rundfunkchor)$/;
const COMPANY =
  /^(?:the |le |il |el )?(?:ballets? (?:de l'|du |de la |national|nacional|royal|of )|royal ballet|tokyo ballet|balletto |corps de ballet|corpo di ballo|cuerpo de baile|tanztheater )|\b(?:dans theater|dance theat(?:er|re)|dance company|compagnie de danse|ballet company)\b/;
const ORCHESTRA =
  /\b(?:orchestre|orchestra|orquesta|orchester|philharmoniker|philharmonic|philharmonique|filarmonica|staatskapelle|kapelle|symphoniker|camerata|concentus|cappella|academy of|accademia bizantina|sinfonietta|ensemble|consort|les arts florissants|les siecles|les musiciens du louvre|les talens lyriques|le concert spirituel|le concert des nations|il giardino armonico|i musici|virtuosi)\b|^(?:quatuor|quartetto|cuarteto|trio|quintette)\s+(?!n[o°.]|en |in |a |pour|per|para|\d|op)[a-z]|\b(?:quartet|quartett)$/;
const PLACE =
  /\b(?:philharmonie|opera|theatre|theater|teatro|auditorium|auditorio|auditori|salle|sala|hall|eglise|chiesa|iglesia|church|cathedrale|cattedrale|catedral|basilique|basilica|chapelle|concertgebouw|bastille|garnier|cite de la musique|scala|palau|musikverein|konzerthaus|maison de la radio|elbphilharmonie|gewandhaus|conservatoire|conservatorio|chateau|castello|kursaal|liceu|liceo|arena|arsenal|corum|staatsoper|festspielhaus|parco della musica)\b/;

const ONLY_FOR_ORCHESTRA =
  /\b(?:for|pour|per|para|fur)\s+(?:[a-z]+\s+(?:and|et|e|y|und)\s+)?(?:orchestra|orchestre|orquesta|orchester|chorus|choeur|coro|chor)\b/;

function clean(text) {
  return text.replace(/^[\s,;:|·•()–—-]+|[\s,;:|·•(–—-]+$/g, "").trim();
}

function findPerson(line, roles) {
  const text = fold(line);

  // Accents change nothing in length for composed letters, so positions in the
  // folded text are valid in the original one. Give up when they are not.
  if (text.length !== line.length) {
    return null;
  }

  const before = text.match(new RegExp(`(?:^|[\\s,(-])(?:${roles})(?:\\s*(?:de|di|by|von|por)\\b)?\\s*[:,)–-]*\\s+`));

  if (before) {
    const rest = line.slice(before.index + before[0].length);
    const name = rest.match(new RegExp(`^${NAME}`, "u"));

    if (name) {
      return { name: clean(name[0]), start: before.index, end: before.index + before[0].length + name[0].length };
    }
  }

  const after = text.match(new RegExp(`\\s*[,:(–-]?\\s*(?<![a-z])(?:${roles})(?![a-z])`));

  if (after) {
    const name = line.slice(0, after.index).match(new RegExp(`${NAME}$`, "u"));

    if (name) {
      return { name: clean(name[0]), start: name.index, end: after.index + after[0].length };
    }
  }

  return null;
}

// "Décors et costumes : Name Surname" gives every role to the same person.
function findStaging(line) {
  const text = fold(line);

  if (text.length !== line.length) {
    return null;
  }

  const labelled = text.match(/^([^:]{3,80}?)\s*:\s*/);
  const words = labelled?.[1].split(ROLE_SEPARATOR).filter(Boolean) || [];
  const names = words.map(
    (word) =>
      STAGING_ROLES.find(([, roles]) => new RegExp(`^(?:${roles})$`).test(word))?.[0],
  );

  if (names.length > 0 && names.every(Boolean)) {
    const name = line.slice(labelled[0].length).match(new RegExp(`^${NAME}`, "u"));

    if (name) {
      return {
        kind: "credits",
        value: { names, person: clean(name[0]) },
        ...restOf(line, { start: 0, end: labelled[0].length + name[0].length }),
      };
    }
  }

  for (const [kind, roles] of STAGING_ROLES) {
    const strict = roles
      .split("|")
      .filter((word) => !LOOSE_WORDS.test(word))
      .join("|");
    const person = findPerson(line, strict);

    if (person) {
      return { kind, value: person.name, ...restOf(line, person) };
    }
  }

  return null;
}

// The list of a CSV column: "Yuja Wang (piano), Accentus (choir)".
export function readSoloists(text) {
  return text
    .split(/\s*[,;]\s*(?![^()]*\))/)
    .map((item) => {
      const [, name, role = ""] = item.match(/^(.*?)\s*(?:\(([^()]*)\))?$/);
      const word = fold(role);
      const known = SOLOIST_WORDS.find(
        ([key, words]) =>
          fold(key) === word || new RegExp(`^(?:${words})$`).test(word),
      )?.[0];
      const other = CHOIR.test(word) ? "Choir" : word === "other" ? "Other" : "Solo";
      return { role: known || other, name: known || !role || /^(?:choir|solo|other)$/.test(word) ? name : item };
    })
    .filter((line) => line.name.trim());
}

// Reads one piece of a line. Returns what it is, or null when it may be music.
export function readField(piece) {
  const line = clean(piece.normalize("NFC")).replace(/^l['’](?=\p{Lu})/u, "");
  const text = fold(line);

  if (!line) {
    return null;
  }

  const staging = findStaging(line);

  if (staging) {
    return staging;
  }

  const conductor = findPerson(line, CONDUCTOR);

  if (conductor) {
    return { kind: "conductor", value: conductor.name, ...restOf(line, conductor) };
  }

  if (ONLY_FOR_ORCHESTRA.test(text)) {
    return null;
  }

  if (CHOIR.test(text)) {
    return { kind: "vocal", value: { role: "Choir", name: line } };
  }

  if (COMPANY.test(text)) {
    return { kind: "company", value: line };
  }

  if (ORCHESTRA.test(text)) {
    return { kind: "orchestra", value: line };
  }

  if (PLACE.test(text)) {
    return { kind: "place", value: line };
  }

  for (const [role, words] of SOLOIST_WORDS) {
    const match = text.match(new RegExp(`^(.+?)\\s*[,:(–-]\\s*(${words})\\)?$`));

    if (match && new RegExp(`^${NAME}$`, "u").test(clean(line.slice(0, match[1].length)))) {
      const name = clean(line.slice(0, match[1].length));
      return {
        kind: "vocal",
        value: { role, name },
      };
    }
  }

  return null;
}

function restOf(line, { start, end }) {
  return {
    rest: [clean(line.slice(0, start)), clean(line.slice(end))].filter(Boolean),
  };
}

// "Max Richter: Recomposed", for composers the catalog does not have.
export function looksLikeCredit(piece) {
  return new RegExp(`^${NAME}\\s*:\\s*\\p{Lu}`, "u").test(piece);
}
