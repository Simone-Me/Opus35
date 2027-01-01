import { getEveningChanges, toDayKey } from "../lib/concerts";
import { getImportKind } from "../lib/importKinds";
import { getFullWorksIndex } from "./catalogService";
import { addWorks, applyConcertChanges } from "./logService";

// Everything here runs on the device. Texts and photos are only read: they are
// never sent to a server nor kept once the page is closed.
const MIN_WIDTH = 1400;
const MAX_WIDTH = 2600;

let matcherPromise = null;

async function loadMatcher(onProgress) {
  const [{ createMatcher }, works] = await Promise.all([
    import("../lib/importer/matcher"),
    getFullWorksIndex(onProgress),
  ]);

  return createMatcher(works);
}

// After a change to the catalog, the next import reads it again.
export function forgetMatcher() {
  matcherPromise = null;
}

// Concerts, or records and lists of music when isConcert is false.
export async function findItems(text, { isConcert, onCatalogProgress }) {
  matcherPromise ||= loadMatcher(onCatalogProgress);

  try {
    const [matcher, { parseConcerts, parseItems }] = await Promise.all([
      matcherPromise,
      import("../lib/importer/parser"),
    ]);
    const read = isConcert ? parseConcerts : parseItems;
    return read(text, matcher, toDayKey());
  } catch (loadError) {
    matcherPromise = null;
    throw loadError;
  }
}

// Text recognition works best on dark letters, on a light background, of a
// reasonable size. Screenshots in dark mode are inverted.
async function prepareImage(file) {
  const bitmap = await createImageBitmap(file);
  const width = Math.min(Math.max(bitmap.width, MIN_WIDTH), MAX_WIDTH);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((bitmap.height * width) / bitmap.width);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  let total = 0;

  for (let index = 0; index < data.length; index += 4) {
    const gray =
      0.3 * data[index] + 0.59 * data[index + 1] + 0.11 * data[index + 2];
    data[index] = gray;
    total += gray;
  }

  const isDark = total / (data.length / 4) < 110;

  for (let index = 0; index < data.length; index += 4) {
    const value = isDark ? 255 - data[index] : data[index];
    data[index] = value;
    data[index + 1] = value;
    data[index + 2] = value;
  }

  context.putImageData(image, 0, 0);
  return canvas;
}

export async function readPhotos(files, language, onProgress) {
  const { createWorker } = await import("tesseract.js");
  let fileIndex = 0;
  const worker = await createWorker(language, 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    logger: ({ status, progress }) => {
      if (status === "recognizing text") {
        onProgress((fileIndex + progress) / files.length);
      }
    },
  });
  const texts = [];

  try {
    for (const file of files) {
      const { data } = await worker.recognize(await prepareImage(file));
      texts.push(data.text);
      fileIndex += 1;
    }
  } finally {
    await worker.terminate();
  }

  // An empty line keeps the photos apart: each may be one record.
  return texts
    .map((content) => content.replace(/\n{2,}/g, "\n").trim())
    .join("\n\n");
}

// Saves imported items where their kind says: concerts, records or wishlist.
// getChanges tells what to do with a concert on a day that already has one.
export async function saveItems({ userId, items, getChanges = getEveningChanges }) {
  const isConcert = (item) => item.kind === "concert";

  await applyConcertChanges({
    userId,
    changes: items.filter(isConcert).flatMap((item) => getChanges(item)),
  });
  await addWorks({
    userId,
    entries: items
      .filter((item) => !isConcert(item))
      .flatMap((item) => {
        const { category, format } = getImportKind(item.kind);
        const record = format && {
          format,
          dateBought: item.date,
          orchestra: item.orchestra,
          conductor: item.conductor,
          comment: item.vocals
            .map((line) => `${line.name} (${line.role})`)
            .join(", "),
        };
        return item.works.map(({ workId }) => ({ workId, category, record }));
      }),
  });
}
