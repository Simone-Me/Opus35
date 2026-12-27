import { hasSupabaseCredentials, supabase } from "../lib/supabaseClient";

const WORKS_BATCH_SIZE = 1000;

function normalizeComposerLink(composerValue) {
  if (Array.isArray(composerValue)) {
    return composerValue[0] || null;
  }

  return composerValue || null;
}

export async function getComposerCatalog() {
  if (!hasSupabaseCredentials) {
    return [];
  }

  const { data, error } = await supabase
    .from("composers")
    .select("id,name,complete_name,epoch,bio,portrait_url,wikipedia_url")
    .order("name", { ascending: true });

  if (error) {
    throw error;
  }

  return data || [];
}

export async function getComposerById(composerId) {
  if (!hasSupabaseCredentials || !composerId) {
    return null;
  }

  const { data, error } = await supabase
    .from("composers")
    .select(
      "id,name,complete_name,epoch,birth,death,bio,portrait_url,wikipedia_url",
    )
    .eq("id", composerId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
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

// Supabase returns at most 1000 rows per request (Bach alone has more).
async function fetchAllRows(buildQuery) {
  const rows = [];

  while (true) {
    const { data, error } = await buildQuery().range(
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

export async function getWorksByComposerId(composerId) {
  if (!hasSupabaseCredentials || !composerId) {
    return [];
  }

  return fetchAllRows(() =>
    supabase
      .from("works")
      .select(
        "id,title,genre,publication_year,popularity,openopus_id,composer_id",
      )
      .eq("composer_id", composerId)
      .order("title", { ascending: true })
      .order("id", { ascending: true }),
  );
}

export async function getWorksIndex() {
  if (!hasSupabaseCredentials) {
    return [];
  }

  const rows = await fetchAllRows(() =>
    supabase
      .from("works")
      .select(
        "id,title,genre,publication_year,popularity,openopus_id,composers(id,name,complete_name,epoch)",
      )
      .order("title", { ascending: true })
      .order("id", { ascending: true }),
  );

  return rows.map((work) => ({
    ...work,
    composer: normalizeComposerLink(work.composers),
  }));
}
