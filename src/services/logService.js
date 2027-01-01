import {
  applyConcertChange,
  createConcertId,
  getConcerts,
} from "../lib/concerts";
import { addRecord, getRecords } from "../lib/records";
import { hasSupabaseCredentials, supabase } from "../lib/supabaseClient";
import { fetchAllRows } from "./catalogService";

export async function getUserLogs(userId) {
  if (!hasSupabaseCredentials || !userId) {
    return [];
  }

  return fetchAllRows(() =>
    supabase
      .from("user_logs")
      .select(
        "id,user_id,work_id,categories,details,created_at,updated_at,works(id,title,genre,composers(id,name,role,epoch))",
      )
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .order("id", { ascending: true }),
  );
}

async function getSingleLog(userId, workId) {
  const { data, error } = await supabase
    .from("user_logs")
    .select("id,user_id,work_id,categories,details,created_at,updated_at")
    .eq("user_id", userId)
    .eq("work_id", workId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

function mergeCategoryDetails(existingDetails, category, categoryDetails) {
  const merged = { ...(existingDetails || {}) };

  if (categoryDetails && Object.keys(categoryDetails).length > 0) {
    merged[category] = categoryDetails;
  }

  return merged;
}

export async function upsertUserLogCategory({
  userId,
  workId,
  category,
  details,
}) {
  const existing = await getSingleLog(userId, workId);

  if (!existing) {
    const payload = {
      user_id: userId,
      work_id: workId,
      categories: [category],
      details: mergeCategoryDetails({}, category, details),
    };

    const { data, error } = await supabase
      .from("user_logs")
      .insert(payload)
      .select("id,user_id,work_id,categories,details,created_at,updated_at")
      .single();

    if (error) {
      throw error;
    }

    return data;
  }

  const categories = Array.from(
    new Set([...(existing.categories || []), category]),
  );
  const mergedDetails = mergeCategoryDetails(
    existing.details,
    category,
    details,
  );

  const { data, error } = await supabase
    .from("user_logs")
    .update({
      categories,
      details: mergedDetails,
    })
    .eq("id", existing.id)
    .select("id,user_id,work_id,categories,details,created_at,updated_at")
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export async function removeUserLogCategory({ userId, workId, category }) {
  const existing = await getSingleLog(userId, workId);

  if (!existing) {
    return;
  }

  const categories = (existing.categories || []).filter(
    (value) => value !== category,
  );
  const nextDetails = { ...(existing.details || {}) };
  delete nextDetails[category];

  if (categories.length === 0) {
    const { error } = await supabase
      .from("user_logs")
      .delete()
      .eq("id", existing.id)
      .eq("user_id", userId);

    if (error) {
      throw error;
    }

    return;
  }

  const { error } = await supabase
    .from("user_logs")
    .update({
      categories,
      details: nextDetails,
    })
    .eq("id", existing.id)
    .eq("user_id", userId);

  if (error) {
    throw error;
  }
}

export async function toggleUserLogCategory({ userId, workId, category }) {
  const existing = await getSingleLog(userId, workId);
  const isActive = Boolean(existing?.categories?.includes(category));

  if (isActive) {
    await removeUserLogCategory({ userId, workId, category });
    return { active: false };
  }

  await upsertUserLogCategory({ userId, workId, category });
  return { active: true };
}

async function writeConcerts({ userId, workId, concerts }) {
  if (concerts.length === 0) {
    await removeUserLogCategory({ userId, workId, category: "heard" });
    return;
  }

  await upsertUserLogCategory({
    userId,
    workId,
    category: "heard",
    details: concerts,
  });
}

// Adds a concert, or replaces the one with the same id.
export async function saveConcert({ userId, workId, concert }) {
  const existing = getConcerts(await getSingleLog(userId, workId));
  // The form holds every field, so what was cleared there must disappear.
  const others = existing.filter((item) => item.id !== concert.id);

  await writeConcerts({
    userId,
    workId,
    concerts: [...others, ...applyConcertChange([], { concert })],
  });
}

export async function removeConcert({ userId, workId, concertId }) {
  const existing = getConcerts(await getSingleLog(userId, workId));

  await writeConcerts({
    userId,
    workId,
    concerts: existing.filter((item) => item.id !== concertId),
  });
}

async function writeRecords({ userId, workId, records }) {
  if (records.length === 0) {
    await removeUserLogCategory({ userId, workId, category: "bought" });
    return;
  }

  await upsertUserLogCategory({
    userId,
    workId,
    category: "bought",
    details: records,
  });
}

// Adds a record, or replaces the one with the same id.
export async function saveRecord({ userId, workId, record }) {
  const existing = getRecords(await getSingleLog(userId, workId));
  await writeRecords({
    userId,
    workId,
    records: [
      ...existing.filter((item) => item.id !== record.id),
      { ...record, id: record.id || createConcertId() },
    ],
  });
}

export async function removeRecord({ userId, workId, recordId }) {
  const existing = getRecords(await getSingleLog(userId, workId));
  await writeRecords({
    userId,
    workId,
    records: existing.filter((item) => item.id !== recordId),
  });
}

const SAVE_BATCH_SIZE = 200;

async function upsertRows(rows) {
  for (let start = 0; start < rows.length; start += SAVE_BATCH_SIZE) {
    const { error } = await supabase
      .from("user_logs")
      .upsert(rows.slice(start, start + SAVE_BATCH_SIZE), {
        onConflict: "user_id,work_id",
      });

    if (error) {
      throw error;
    }
  }
}

// Many works at once in the records or in the wishlist.
// entries: [{ workId, category, record }]
export async function addWorks({ userId, entries }) {
  if (entries.length === 0) {
    return;
  }

  const logs = new Map(
    (await getUserLogs(userId)).map((log) => [log.work_id, log]),
  );
  const rows = new Map();

  entries.forEach(({ workId, category, record }) => {
    const row = rows.get(workId) || {
      user_id: userId,
      work_id: workId,
      categories: logs.get(workId)?.categories || [],
      details: logs.get(workId)?.details || {},
    };

    rows.set(workId, {
      ...row,
      categories: [...new Set([...row.categories, category])],
      details: record
        ? { ...row.details, bought: addRecord(getRecords(row), record) }
        : row.details,
    });
  });

  await upsertRows([...rows.values()]);
}

// Many concerts at once, for imports and for the works of one evening.
// changes: [{ workId, concert }] or [{ workId, removeId }]
export async function applyConcertChanges({ userId, changes }) {
  if (changes.length === 0) {
    return;
  }

  const logs = new Map(
    (await getUserLogs(userId)).map((log) => [log.work_id, log]),
  );
  const byWork = new Map();

  changes.forEach((change) => {
    const log = logs.get(change.workId);
    byWork.set(
      change.workId,
      applyConcertChange(byWork.get(change.workId) || getConcerts(log), change),
    );
  });

  const rows = [];
  const emptyLogIds = [];

  byWork.forEach((concerts, workId) => {
    const log = logs.get(workId);
    const others = (log?.categories || []).filter((item) => item !== "heard");
    const details = { ...(log?.details || {}) };
    delete details.heard;

    if (concerts.length === 0 && others.length === 0) {
      if (log) {
        emptyLogIds.push(log.id);
      }
      return;
    }

    rows.push({
      user_id: userId,
      work_id: workId,
      categories: concerts.length > 0 ? [...others, "heard"] : others,
      details: concerts.length > 0 ? { ...details, heard: concerts } : details,
    });
  });

  await upsertRows(rows);

  if (emptyLogIds.length > 0) {
    const { error } = await supabase
      .from("user_logs")
      .delete()
      .in("id", emptyLogIds)
      .eq("user_id", userId);

    if (error) {
      throw error;
    }
  }
}
