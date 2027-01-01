import { hasSupabaseCredentials, supabase } from "../lib/supabaseClient";

async function callRpc(name, params) {
  const { data, error } = await supabase.rpc(name, params);

  if (error) {
    throw error;
  }

  return data;
}

const PENDING_KEY = "opus35-missing-works";

// The concert or record a missing work belongs to stays on this device: only
// composer and title are sent.
function readPending() {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY)) || [];
  } catch {
    return [];
  }
}

function writePending(items) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(items));
  } catch {
    // Without storage the answer still arrives, without the concert.
  }
}

// works: [{ composer, title, item }], with the imported item or nothing.
// The same work can come from several concerts: it is sent once.
export async function requestWorks(works) {
  const getKey = ({ composer, title }) => `${composer}|${title}`;
  const unique = [
    ...new Map(works.map((work) => [getKey(work), work])).values(),
  ];
  const rows = await callRpc("request_catalog_works", {
    p_items: unique.map(({ composer, title }) => ({ composer, title })),
  });
  const ids = new Map(
    unique.map((work, index) => [getKey(work), rows[index].request_id]),
  );
  const sent = works
    .filter(({ item }) => item)
    .map((work) => ({ requestId: ids.get(getKey(work)), item: work.item }));
  const isSame = (left, right) =>
    left.requestId === right.requestId &&
    left.item.kind === right.item.kind &&
    left.item.date === right.item.date;

  writePending([
    ...readPending().filter((old) => !sent.some((next) => isSame(old, next))),
    ...sent,
  ]);
}

export function getPendingItems(requestId) {
  return readPending()
    .filter((entry) => entry.requestId === requestId)
    .map((entry) => entry.item);
}

export async function closeAnswer(requestId) {
  await callRpc("mark_catalog_answer_seen", { p_request_id: requestId });
  writePending(readPending().filter((entry) => entry.requestId !== requestId));
}

export async function getCatalogNotices() {
  return hasSupabaseCredentials ? callRpc("get_catalog_notices") : null;
}

export function getOpenRequests() {
  return callRpc("get_open_catalog_requests");
}

export function addRequestedWork(requestId, work) {
  return callRpc("resolve_catalog_request", {
    p_request_id: requestId,
    p_work: work,
  });
}

export function declineRequest(requestId) {
  return callRpc("resolve_catalog_request", { p_request_id: requestId });
}
