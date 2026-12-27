import { format } from "date-fns";
import { hasSupabaseCredentials, supabase } from "../lib/supabaseClient";

const UNIQUE_VIOLATION_CODE = "23505";

// The day changes at the user's midnight, not at midnight UTC.
function toLocalDayKey(value) {
  return format(value, "yyyy-MM-dd");
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function normalizeComposerLink(composerValue) {
  if (Array.isArray(composerValue)) {
    return composerValue[0] || null;
  }

  return composerValue || null;
}

function normalizeRecommendationRecord(record) {
  if (!record) {
    return null;
  }

  return {
    ...record,
    work: record.works
      ? {
          ...record.works,
          composer: normalizeComposerLink(record.works.composers),
        }
      : null,
  };
}

export async function getDailyRecommendation({ userId, day = new Date() }) {
  if (!hasSupabaseCredentials || !userId) {
    return null;
  }

  const dayKey = toLocalDayKey(day);

  const { data, error } = await supabase
    .from("daily_recommendations")
    .select(
      "id,user_id,work_id,recommendation_date,created_at,works(id,title,genre,publication_year,composer_id,composers(id,name,complete_name,epoch))",
    )
    .eq("user_id", userId)
    .eq("recommendation_date", dayKey)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return normalizeRecommendationRecord(data);
}

// Picks among all works in the database, not only those on the device. With
// at most 365 excluded works out of thousands, a few tries always suffice.
async function pickRandomWork(excludedIds) {
  const { count, error: countError } = await supabase
    .from("works")
    .select("id", { count: "exact", head: true });

  if (countError) {
    throw countError;
  }

  let work = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const position = Math.floor(Math.random() * (count || 0));
    const { data, error } = await supabase
      .from("works")
      .select("id")
      .order("id", { ascending: true })
      .range(position, position);

    if (error) {
      throw error;
    }

    work = data?.[0] || work;

    if (work && !excludedIds.has(work.id)) {
      return work;
    }
  }

  if (!work) {
    throw new Error("No works available to generate a recommendation.");
  }

  return work;
}

export async function generateDailyRecommendation({
  userId,
  day = new Date(),
}) {
  if (!hasSupabaseCredentials || !userId) {
    throw new Error(
      "Sign in and configure Supabase to generate recommendations.",
    );
  }

  const existing = await getDailyRecommendation({ userId, day });

  if (existing) {
    return {
      recommendation: existing,
      created: false,
    };
  }

  const dayKey = toLocalDayKey(day);
  const minDate = addDays(dayKey, -364);

  const { data: usedRecords, error: usedError } = await supabase
    .from("daily_recommendations")
    .select("work_id")
    .eq("user_id", userId)
    .gte("recommendation_date", minDate)
    .lt("recommendation_date", dayKey);

  if (usedError) {
    throw usedError;
  }

  const usedWorkIds = new Set((usedRecords || []).map((item) => item.work_id));

  const selectedWork = await pickRandomWork(usedWorkIds);

  const { error: insertError } = await supabase
    .from("daily_recommendations")
    .insert({
      user_id: userId,
      work_id: selectedWork.id,
      recommendation_date: dayKey,
    });

  if (insertError && insertError.code !== UNIQUE_VIOLATION_CODE) {
    throw insertError;
  }

  const recommendation = await getDailyRecommendation({ userId, day });

  return {
    recommendation,
    created: !insertError,
  };
}
