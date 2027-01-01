import { t } from "../lib/i18n";
import { hasSupabaseCredentials, supabase } from "../lib/supabaseClient";
import { normalizeUsername } from "../lib/username";
import {
  saveConcert,
  saveRecord,
  upsertUserLogCategory,
} from "./logService";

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

export function inviteToConcert({ workId, recipientId, concertDate }) {
  return callRpc("invite_to_concert", {
    p_work_id: workId,
    p_recipient_id: recipientId,
    p_concert_date: concertDate,
  });
}

export function respondToInvitation({ invitationId, accept }) {
  return callRpc("respond_to_invitation", {
    p_invitation_id: invitationId,
    p_accept: accept,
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
  if (category === "heard") {
    await saveConcert({ userId, workId, concert: details });
  } else if (category === "bought") {
    await saveRecord({ userId, workId, record: details });
  } else {
    await upsertUserLogCategory({ userId, workId, category, details });
  }

  const failures = [];

  for (const invitee of invitees) {
    try {
      await inviteToConcert({
        workId,
        recipientId: invitee.id,
        concertDate: details.date,
      });
    } catch (inviteError) {
      failures.push(`@${invitee.username}: ${t(inviteError.message)}`);
    }
  }

  return failures.length > 0
    ? `${t("Concert saved, but some invitations were not sent.")} ${failures.join(" ")}`
    : "";
}
