import {
  clearLocal,
  readAllLocal,
  readLocal,
  writeLocal,
} from "../lib/localStore";
import { hasSupabaseCredentials, supabase } from "../lib/supabaseClient";

// The catalog (composers and works) is public and rarely changes, so it is
// kept on the device and only downloaded when missing or old. The personal
// journal always stays in Supabase.
const DAY_MS = 24 * 60 * 60 * 1000;
const COMPOSERS_KEY = "composers";
const COMPOSERS_MAX_AGE = DAY_MS;
const WORKS_PREFIX = "works:";
const WORKS_MAX_AGE = 30 * DAY_MS;
const WORKS_BATCH_SIZE = 1000;
const COMPOSER_COLUMNS =
  "id,name,complete_name,epoch,birth,death,bio,portrait_url,wikipedia_url";
const WORK_COLUMNS = "id,title,genre,publication_year,popularity,composer_id";

// Supabase returns at most 1000 rows per request (Bach alone has more).
export async function fetchAllRows(buildQuery) {
  const rows = [];

  while (true) {
    const { data, error } = await buildQuery(rows.length).range(
      rows.length,
      rows.length + WORKS_BATCH_SIZE - 1,
    );

    if (error) {
      throw error;
    }

    rows.push(...(data || []));

    if (!data || data.length < WORKS_BATCH_SIZE) {
      return rows;
    }
  }
}

// Uses the copy on the device while it is recent. An old copy is still better
// than nothing when the network fails.
async function readThrough({ key, maxAge, download, force = false }) {
  const local = await readLocal(key).catch(() => undefined);

  if (local && !force && Date.now() - local.savedAt < maxAge) {
    return local;
  }

  try {
    const fresh = { ...(await download()), savedAt: Date.now() };
    await writeLocal([[key, fresh]]);
    return fresh;
  } catch (downloadError) {
    if (local && !force) {
      return local;
    }

    throw downloadError;
  }
}

export async function getComposerCatalog() {
  if (!hasSupabaseCredentials) {
    return [];
  }

  const { composers } = await readThrough({
    key: COMPOSERS_KEY,
    maxAge: COMPOSERS_MAX_AGE,
    download: async () => {
      const { data, error } = await supabase
        .from("composers")
        .select("id,name,complete_name,epoch")
        .order("name", { ascending: true });

      if (error) {
        throw error;
      }

      return { composers: data || [] };
    },
  });

  return composers;
}

async function fetchComposer(composerId) {
  const { data, error } = await supabase
    .from("composers")
    .select(COMPOSER_COLUMNS)
    .eq("id", composerId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

// Composer details with all their works: { composer, works, savedAt }.
export async function getComposerWithWorks(composerId, { force } = {}) {
  if (!hasSupabaseCredentials || !composerId) {
    return { composer: null, works: [] };
  }

  return readThrough({
    key: WORKS_PREFIX + composerId,
    maxAge: WORKS_MAX_AGE,
    force,
    download: async () => {
      const [composer, works] = await Promise.all([
        fetchComposer(composerId),
        fetchAllRows(() =>
          supabase
            .from("works")
            .select(WORK_COLUMNS)
            .eq("composer_id", composerId)
            .order("title", { ascending: true })
            .order("id", { ascending: true }),
        ),
      ]);

      if (!composer) {
        throw new Error("Composer not found.");
      }

      return { composer, works };
    },
  });
}

export async function enrichComposerFromWikipedia(composerId) {
  if (!hasSupabaseCredentials) {
    return null;
  }

  const { data, error } = await supabase.functions.invoke(
    "wikipedia-enrichment",
    {
      body: { composerId },
    },
  );

  if (error) {
    throw error;
  }

  return data;
}

// Reloads the composer after an enrichment and updates the local copy.
export async function refreshComposer(composerId) {
  const composer = await fetchComposer(composerId);
  const local = await readLocal(WORKS_PREFIX + composerId);

  if (composer && local) {
    await writeLocal([[WORKS_PREFIX + composerId, { ...local, composer }]]);
  }

  return composer;
}

export async function getDownloadedComposerIds() {
  const entries = await readAllLocal(WORKS_PREFIX);
  return entries.map((entry) => entry.composer.id);
}

// Every work kept on this device, with its composer.
export async function getLocalWorksIndex() {
  const entries = await readAllLocal(WORKS_PREFIX);

  return entries
    .flatMap(({ composer, works }) =>
      works.map((work) => ({ ...work, composer })),
    )
    .sort((left, right) => left.title.localeCompare(right.title));
}

export async function downloadFullCatalog(onProgress) {
  const { count, error } = await supabase
    .from("works")
    .select("id", { count: "exact", head: true });

  if (error) {
    throw error;
  }

  const composers = await fetchAllRows(() =>
    supabase.from("composers").select(COMPOSER_COLUMNS).order("id"),
  );
  const works = await fetchAllRows((loaded) => {
    onProgress(count ? Math.min(loaded / count, 1) : 0);

    return supabase
      .from("works")
      .select(WORK_COLUMNS)
      .order("title", { ascending: true })
      .order("id", { ascending: true });
  });

  const worksByComposer = new Map(composers.map(({ id }) => [id, []]));
  works.forEach((work) => worksByComposer.get(work.composer_id)?.push(work));

  const savedAt = Date.now();
  await writeLocal(
    composers.map((composer) => [
      WORKS_PREFIX + composer.id,
      { composer, works: worksByComposer.get(composer.id), savedAt },
    ]),
  );
}

export function removeLocalCatalog() {
  return clearLocal();
}

// Import needs every title. Downloads the catalog only when it is incomplete.
export async function getFullWorksIndex(onProgress) {
  const [composers, downloadedIds] = await Promise.all([
    getComposerCatalog(),
    getDownloadedComposerIds(),
  ]);

  if (downloadedIds.length < composers.length) {
    await downloadFullCatalog(onProgress);
  }

  return getLocalWorksIndex();
}
