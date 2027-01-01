import { fold } from "./normalize.js";

const COLUMNS = {
  date: /^(date|data|fecha|datum|day|jour|giorno|dia)\b/,
  place: /^(place|venue|lieu|luogo|lugar|location|sala|salle|hall|ort|theatre|teatro)\b/,
  orchestra: /^(orchestr|orquesta|ensemble|formation)/,
  conductor: /^(conductor|chef|direttore|direction|direzione|dirigent|director|direccion)/,
  stageDirector: /^(stage|mise en scene|metteur|regia|regista|puesta|escena)/,
  composer: /^(composer|compositeur|compositore|compositor|komponist|autore|auteur|autor)/,
  work: /^(work|title|titre|titolo|titulo|oeuvre|opera|obra|piece|programme|program|programma|programa|werk|opus|brano)/,
};

function splitRow(line, delimiter) {
  const cells = [];
  let cell = "";
  let isQuoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (character === '"' && isQuoted && line[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"' && (isQuoted || cell === "")) {
      isQuoted = !isQuoted;
    } else if (character === delimiter && !isQuoted) {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += character;
    }
  }

  return [...cells, cell.trim()];
}

// A list exported from a spreadsheet: the first row names the columns.
// Returns [{ date, preset, composer, work, lines }], or null when the text is not such a list.
export function readTable(text) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  const delimiter = ["\t", ";", ","].find(
    (candidate) => (lines[0] || "").split(candidate).length > 1,
  );

  if (!delimiter || lines.length < 2) {
    return null;
  }

  const fields = splitRow(lines[0], delimiter).map((title) =>
    Object.keys(COLUMNS).find((field) => COLUMNS[field].test(fold(title))),
  );

  if (!fields.includes("date") || new Set(fields.filter(Boolean)).size < 2) {
    return null;
  }

  return lines.slice(1).map((line) => {
    const row = {};
    splitRow(line, delimiter).forEach((cell, index) => {
      const field = fields[index];

      if (field && cell) {
        row[field] = row[field] ? `${row[field]} ${cell}` : cell;
      }
    });

    const { date, composer, work, ...preset } = row;
    return {
      date: date || "",
      preset,
      composer,
      work,
      lines: [[composer, work].filter(Boolean).join(": ")].filter(Boolean),
    };
  });
}

// Calendar export (.ics).
export function readCalendar(text) {
  if (!/BEGIN:VEVENT/.test(text)) {
    return null;
  }

  const unfolded = text.replace(/\r?\n[ \t]/g, "");

  return unfolded
    .split("BEGIN:VEVENT")
    .slice(1)
    .map((block) => {
      const read = (name) =>
        (block.match(new RegExp(`^${name}(?:;[^:\\n]*)?:(.*)$`, "m"))?.[1] || "")
          .replace(/\\n/gi, "\n")
          .replace(/\\([,;\\])/g, "$1")
          .trim();
      const day = read("DTSTART").match(/^(\d{4})(\d{2})(\d{2})/);
      const place = read("LOCATION").split(/[,\n]/)[0].trim();

      return {
        date: day ? `${day[1]}-${day[2]}-${day[3]}` : "",
        preset: place ? { place } : {},
        lines: [read("SUMMARY"), ...read("DESCRIPTION").split("\n")].filter(Boolean),
      };
    });
}
