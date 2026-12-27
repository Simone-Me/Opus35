import { hasSupabaseCredentials, supabase } from "../lib/supabaseClient";
import { normalizeUsername } from "../lib/username";
import { upsertUserLogCategory } from "./logService";

async function callRpc(name, params) {
  if (!hasSupabaseCredentials) {
    throw new Error("Configure Supabase to use social features.");
  }

  const { data, error } = await supabase.rpc(name, params);

  if (error) {
    throw error;
  }

  return data;
}

export async function getUsername(userId) {
  const { data, error } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data?.username || "";
}

export async function saveUsername({ userId, username }) {
  const normalized = normalizeUsername(username);
  const { error } = await supabase
    .from("profiles")
    .upsert({ id: userId, username: normalized });

  if (error) {
    throw error.code === "23505"
      ? new Error("This username is already taken.")
      : error;
  }

  return normalized;
}

export function isUsernameAvailable(username) {
  return callRpc("is_username_available", {
    p_username: normalizeUsername(username),
  });
}

export function searchUsers(query) {
  return callRpc("search_users", { p_query: query });
}

export function getMyInvitations() {
  return callRpc("get_my_invitations");
}

export function inviteToConcert({ workId, recipientId }) {
  return callRpc("invite_to_concert", {
    p_work_id: workId,
    p_recipient_id: recipientId,
  });
}

export function respondToInvitation({ invitationId, accept, replace = false }) {
  return callRpc("respond_to_invitation", {
    p_invitation_id: invitationId,
    p_accept: accept,
    p_replace: replace,
  });
}

export function markInvitationAnswersSeen() {
  return callRpc("mark_invitation_answers_seen");
}

export function removeInvitation(invitationId) {
  return callRpc("remove_invitation", { p_invitation_id: invitationId });
}

// Saves a journal entry, then sends the invitations picked in the modal.
// Resolves with a message when the entry was saved but an invitation failed.
export async function saveCategoryWithInvites({
  userId,
  workId,
  category,
  details,
  invitees = [],
}) {
  await upsertUserLogCategory({ userId, workId, category, details });

  const failures = [];

  for (const invitee of invitees) {
    try {
      await inviteToConcert({ workId, recipientId: invitee.id });
    } catch (inviteError) {
      failures.push(`@${invitee.username}: ${inviteError.message}`);
    }
  }

  return failures.length > 0
    ? `Concert saved, but some invitations were not sent. ${failures.join(" ")}`
    : "";
}
