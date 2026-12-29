// Turns titles written in English, French, Italian, Spanish or German into the
// same set of tokens, so "Symphonie n° 5 en ut dièse mineur" and "Symphony
// no. 5 in C sharp minor" can be compared.

export function fold(text) {
  return (text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”«»„]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .replace(/ø/gi, "o")
    .replace(/ł/gi, "l")
    .replace(/ß/g, "ss")
    .toLowerCase();
}

const TRANSLATIONS = {
  symphony: "symphonie sinfonia sinfonie symphonies",
  concerto: "concierto konzert concertos concerti",
  sonata: "sonate sonaten sonatas",
  quartet: "quatuor quartetto cuarteto quartett streichquartett",
  quintet: "quintette quintetto quinteto quintett",
  sextet: "sextuor sestetto sexteto sextett",
  octet: "octuor ottetto octeto oktett",
  overture: "ouverture obertura ouverture",
  mass: "messe messa misa missa",
  variation: "variations variazioni variaciones variationen",
  fantasy: "fantaisie fantasia fantasie",
  nocturne: "notturno nocturno nocturnes notturni nocturnos",
  waltz: "valse valses valzer vals walzer waltzes",
  ballad: "ballade ballades ballata balada",
  violin: "violon violino violine violins",
  viola: "alto bratsche",
  cello: "violoncelle violoncello violonchelo",
  piano: "pianoforte klavier",
  flute: "flauto flauta flote",
  clarinet: "clarinette clarinetto clarinete klarinette",
  oboe: "hautbois",
  bassoon: "basson fagotto fagot fagott",
  horn: "cor corno trompa",
  trumpet: "trompette tromba trompeta trompete",
  harp: "harpe arpa harfe",
  guitar: "guitare chitarra guitarra gitarre",
  organ: "orgue organo orgel",
  string: "cordes archi cuerdas streicher strings",
  orchestra: "orchestre orquesta orchester",
  cantata: "cantate kantate",
  passion: "passione pasion",
  dance: "danse danses danza danze danzas tanze dances",
  song: "lied lieder chants canti canciones songs",
  prelude: "preludio preludes preludi preludios praludium",
  etude: "etudes studio studi estudio estudios studies",
  rhapsody: "rhapsodie rapsodia",
  serenade: "serenata",
  suite: "suites",
  two: "deux due dos zwei",
  three: "trois tre tres drei",
  double: "doppio doble doppel",
  triple: "triplo tripel",
};

const WORDS = new Map(
  Object.entries(TRANSLATIONS).flatMap(([canonical, words]) =>
    words.split(" ").map((word) => [word, canonical]),
  ),
);

const STOP_WORDS = new Set(
  "a an the of for and in on to by from with le la les l un une des du de d et en pour au aux sur avec il lo gli i del della dei delle e per con el los las y para der die das und fur mit im zu von op opus no n nr extrait extraits excerpts version concert programme program programma programa".split(
    " ",
  ),
);

const MAJOR = "majeur|maggiore|mayor|major|dur";
const MINOR = "mineur|minore|menor|minor|moll";
const FLAT = "bemolle|bemol|flat";
const SHARP = "diese|diesis|sostenido|sharp";
const LATIN_NOTES = {
  ut: "c", do: "c", re: "d", mi: "e", fa: "f", sol: "g", la: "a", si: "b",
};
const GERMAN_NOTES = {
  h: "b", b: "b-flat", es: "e-flat", as: "a-flat", des: "d-flat", ges: "g-flat",
  cis: "c-sharp", fis: "f-sharp", gis: "g-sharp", dis: "d-sharp",
};
const KEY_REGEX = new RegExp(
  `\\b(ut|do|re|mi|fa|sol|la|si|cis|fis|gis|dis|des|ges|es|as|[a-h])[\\s-]*(${FLAT}|${SHARP})?[\\s-]*(${MAJOR}|${MINOR})\\b`,
  "g",
);

function keyToken(_, note, accidental, mode) {
  let name = LATIN_NOTES[note] || note;

  if (mode === "dur" || mode === "moll") {
    name = GERMAN_NOTES[note] || name;
  } else if (accidental) {
    name += new RegExp(`^(${FLAT})$`).test(accidental) ? "-flat" : "-sharp";
  }

  const isMajor = new RegExp(`^(${MAJOR})$`).test(mode);
  return ` key:${name}-${isMajor ? "major" : "minor"} `;
}

const NUMBERED_FORMS =
  "symphonie|symphony|sinfonia|sinfonie|concerto|concierto|konzert|sonate|sonata|quatuor|quartetto|quartet|cuarteto|quartett";

export function toTokens(text) {
  const marked = fold(text)
    .replace(/\bhob\.?\s*([ivxl]+[a-z]?)\s*[:.]?\s*(\d+)/g, " cat:hob$1-$2 ")
    .replace(/\b(bwv|rv|hwv|wwv|swv|woo|buxwv|trv)\.?\s*(\d+)[a-z]?/g, " cat:$1-$2 ")
    .replace(/\bk(?:v|\.)?\s?(\d+)[a-z]?\b/g, " cat:k-$1 ")
    .replace(/\b([ds])\.\s?(\d+)\b/g, " cat:$1-$2 ")
    .replace(/\bop(?:us|\.)?\s*(\d+)[a-z]?\b/g, " op:$1 ")
    .replace(KEY_REGEX, keyToken)
    .replace(/(?:\bn(?:o|r|um|umero|umber|ummer)?[.°º]*|#)\s*(\d+)\b/g, " no:$1 ")
    .replace(
      new RegExp(`\\b(\\d+)(?:e|eme|th|st|nd|rd|a|o|\\.)?\\s+(?=${NUMBERED_FORMS})`, "g"),
      " no:$1 ",
    )
    .replace(
      new RegExp(`\\b(${NUMBERED_FORMS})((?:\\s+[a-z']+){0,3}?)\\s+(\\d{1,2})\\b`, "g"),
      " $1$2 no:$3 ",
    );

  const tokens = new Set();

  marked.split(/[^a-z0-9:-]+|(?<![a-z0-9]-?[a-z]*)-/).forEach((raw) => {
    if (/^(cat|op|no|key):/.test(raw)) {
      tokens.add(raw);
      return;
    }

    raw.split(/[-:]/).forEach((part) => {
      if (!part || STOP_WORDS.has(part)) {
        return;
      }

      const word = WORDS.get(part) || part;
      tokens.add(
        word.length > 4 && word.endsWith("s") && !WORDS.has(part)
          ? word.slice(0, -1)
          : word,
      );
    });
  });

  return tokens;
}
