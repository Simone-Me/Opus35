// The photo reader runs in the browser. Its files are served by this site, so
// nothing is asked to other companies' servers while reading a photo.
import { cp, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const target = new URL("public/ocr/", root);
const LANGUAGES = ["eng", "fra", "ita", "spa", "deu"];
const CORES = ["relaxedsimd-lstm", "simd-lstm", "lstm"];

function copy(from, to) {
  return cp(
    fileURLToPath(new URL(`node_modules/${from}`, root)),
    fileURLToPath(new URL(to, target)),
  );
}

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await Promise.all([
  copy("tesseract.js/dist/worker.min.js", "worker.min.js"),
  ...CORES.map((core) =>
    copy(
      `tesseract.js-core/tesseract-core-${core}.wasm.js`,
      `tesseract-core-${core}.wasm.js`,
    ),
  ),
  ...LANGUAGES.map((language) =>
    copy(
      `@tesseract.js-data/${language}/4.0.0_best_int/${language}.traineddata.gz`,
      `${language}.traineddata.gz`,
    ),
  ),
]);
