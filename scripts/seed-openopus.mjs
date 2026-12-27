import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";

const OPENOPUS_COMPOSERS_URL = "https://api.openopus.org/composer/list/name";
const WORK_DATES_URL = new URL("../data/work-dates.json", import.meta.url);

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error(
    "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running the seed.",
  );
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
});

function toInteger(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function chunkArray(items, size) {
  const chunks = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed request (${response.status}): ${url}`);
  }
  return response.json();
}

async function upsertInChunks(tableName, rows, chunkSize = 500) {
  for (const chunk of chunkArray(rows, chunkSize)) {
    const { error } = await supabase
      .from(tableName)
      .upsert(chunk, { onConflict: "openopus_id" });
    if (error) {
      throw new Error(`Upsert failed for table ${tableName}: ${error.message}`);
    }
  }
}

async function seed() {
  console.log("Fetching all composers from OpenOpus...");
  const workDates = JSON.parse(await readFile(WORK_DATES_URL, "utf8"));
  const composerLists = await Promise.all(
    [..."abcdefghijklmnopqrstuvwxyz"].map((letter) =>
      fetchJson(`${OPENOPUS_COMPOSERS_URL}/${letter}.json`),
    ),
  );
  const composers = [
    ...new Map(
      composerLists
        .flatMap((list) => list.composers || [])
        .map((composer) => [composer.id, composer]),
    ).values(),
  ];

  if (composers.length === 0) {
    throw new Error("OpenOpus returned no composers.");
  }

  const composerRows = composers.map((composer) => ({
    openopus_id: toInteger(composer.id),
    name: composer.name,
    complete_name: composer.complete_name || null,
    epoch: composer.epoch || null,
    birth: toInteger(composer.birth),
    death: toInteger(composer.death),
    portrait_url: composer.portrait || null,
  }));

  await upsertInChunks("composers", composerRows, 200);
  console.log(`Upserted ${composerRows.length} composers.`);

  const composerIdMap = new Map(
    (
      await supabase
        .from("composers")
        .select("id,openopus_id")
        .then(({ data, error }) => {
          if (error) {
            throw error;
          }
          return data || [];
        })
    ).map((row) => [row.openopus_id, row.id]),
  );

  const workRows = [];
  const datedWorkRows = [];

  for (const composer of composers) {
    const composerOpenOpusId = toInteger(composer.id);
    const composerId = composerIdMap.get(composerOpenOpusId);

    if (!composerId) {
      continue;
    }

    const worksUrl = `https://api.openopus.org/work/list/composer/${composerOpenOpusId}/genre/all.json`;

    try {
      const worksPayload = await fetchJson(worksUrl);
      const works = worksPayload.works || [];

      works.forEach((work) => {
        const openopusWorkId = toInteger(work.id);

        if (!openopusWorkId || !work.title) {
          return;
        }

        const publicationYear = workDates[openopusWorkId];
        const row = {
          composer_id: composerId,
          openopus_id: openopusWorkId,
          title: work.title,
          genre: work.genre || null,
          popularity: toInteger(work.popular),
        };

        // OpenOpus has no dates. Rows without a known year are sent apart,
        // without that column, so a seed never erases a year already stored.
        if (publicationYear) {
          datedWorkRows.push({ ...row, publication_year: publicationYear });
        } else {
          workRows.push(row);
        }
      });
    } catch (error) {
      console.warn(
        `Skipping works for composer ${composer.name}: ${error.message}`,
      );
    }
  }

  await upsertInChunks("works", workRows, 500);
  await upsertInChunks("works", datedWorkRows, 500);
  console.log(
    `Upserted ${workRows.length + datedWorkRows.length} works, ${datedWorkRows.length} with a date.`,
  );
  console.log("Seed complete.");
}

seed().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
