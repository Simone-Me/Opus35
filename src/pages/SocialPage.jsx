import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import UserSearch from "../components/UserSearch";
import { getConcerts } from "../lib/concerts";
import { hasSupabaseCredentials } from "../lib/supabaseClient";
import { isValidUsername, USERNAME_HINT } from "../lib/username";
import { getUserLogs } from "../services/logService";
import {
  inviteToConcert,
  removeInvitation,
  saveUsername,
} from "../services/socialService";

function UsernameForm({ userId, username, onSaved }) {
  const [draft, setDraft] = useState(username);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    if (!isValidUsername(draft)) {
      setError(USERNAME_HINT);
      return;
    }

    setError("");
    setIsSaving(true);

    try {
      setDraft(await saveUsername({ userId, username: draft }));
      await onSaved();
      setMessage("Username saved.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="social-card" onSubmit={handleSubmit}>
      <h2>{username ? "Your username" : "Choose your username"}</h2>
      <p className="text-muted">
        Other users find you by this name. Your email and your journal stay
        private.
      </p>
      <div className="inline-form">
        <input
          className="input"
          aria-label="Username"
          autoCapitalize="none"
          autoComplete="off"
          maxLength={20}
          placeholder="username"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button className="btn" type="submit" disabled={isSaving}>
          {isSaving ? "Saving..." : "Save"}
        </button>
      </div>
      <p className="text-muted">{USERNAME_HINT}</p>
      {message && <div className="alert">{message}</div>}
      {error && <div className="alert error">{error}</div>}
    </form>
  );
}

function SocialPage() {
  const { user, social, journalVersion } = useOutletContext();
  const { username, invitations, isLoaded, refresh } = social;
  const [concerts, setConcerts] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedKey, setSelectedKey] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!user?.id) {
      return;
    }

    getUserLogs(user.id)
      .then((logs) =>
        setConcerts(
          logs
            .flatMap((log) =>
              getConcerts(log).map((concert) => ({
                key: `${log.work_id}|${concert.date}`,
                workId: log.work_id,
                title: log.works?.title || "Untitled work",
                date: concert.date,
              })),
            )
            .filter((concert) => concert.date)
            .sort((left, right) => right.date.localeCompare(left.date)),
        ),
      )
      .catch((loadError) => setError(loadError.message));
  }, [user?.id, journalVersion]);

  const shared = useMemo(
    () => invitations.filter((item) => item.status === "accepted"),
    [invitations],
  );
  const waiting = useMemo(
    () =>
      invitations.filter(
        (item) => item.status === "pending" && item.direction === "sent",
      ),
    [invitations],
  );

  async function runAction(action, successMessage) {
    setIsBusy(true);
    setError("");
    setMessage("");

    try {
      await action();
      await refresh();
      setMessage(successMessage);
      return true;
    } catch (actionError) {
      setError(actionError.message);
      return false;
    } finally {
      setIsBusy(false);
    }
  }

  async function handleInvite(event) {
    event.preventDefault();

    const concert = concerts.find((item) => item.key === selectedKey);

    if (!concert) {
      return;
    }

    const isSent = await runAction(
      () =>
        inviteToConcert({
          workId: concert.workId,
          concertDate: concert.date,
          recipientId: selectedUser.id,
        }),
      `Request sent to @${selectedUser.username}.`,
    );

    if (isSent) {
      setSelectedUser(null);
      setSelectedKey("");
    }
  }

  if (!user) {
    return (
      <main className="page">
        <h1>Social</h1>
        <p className="text-muted">
          <Link to="/auth?mode=login">Sign in</Link> to find other listeners and
          share the concerts you attended together.
        </p>
      </main>
    );
  }

  if (!hasSupabaseCredentials || !isLoaded) {
    return (
      <main className="page">
        <h1>Social</h1>
        <p className="text-muted">
          Loading. If this message stays, social features are not available right
          now.
        </p>
      </main>
    );
  }

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Social</h1>
          <p className="text-muted">
            Find other listeners and share the concerts you attended together.
          </p>
        </div>
      </div>

      <UsernameForm userId={user.id} username={username} onSaved={refresh} />

      {username && (
        <section className="social-card">
          <h2>Find people</h2>
          <UserSearch
            label="Search a username"
            renderAction={(person) => {
              const count = shared.filter(
                (item) => item.other_user_id === person.id,
              ).length;

              return (
                <span className="user-row-actions">
                  {count > 0 && (
                    <span className="text-muted">{count} together</span>
                  )}
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => setSelectedUser(person)}
                  >
                    Add to a concert
                  </button>
                </span>
              );
            }}
          />

          {selectedUser && (
            <form className="social-invite" onSubmit={handleInvite}>
              <label className="form-field">
                <span>
                  Concert attended with <strong>@{selectedUser.username}</strong>
                </span>
                <select
                  className="select"
                  required
                  value={selectedKey}
                  onChange={(event) => setSelectedKey(event.target.value)}
                >
                  <option value="">Choose a concert</option>
                  {concerts.map((concert) => (
                    <option key={concert.key} value={concert.key}>
                      {concert.date} · {concert.title}
                    </option>
                  ))}
                </select>
              </label>
              {concerts.length === 0 && (
                <p className="text-muted">
                  First mark a work as Attended, with its date, on a composer
                  page.
                </p>
              )}
              <div className="notification-actions">
                <button
                  className="btn btn-small btn-primary"
                  type="submit"
                  disabled={isBusy || !selectedKey}
                >
                  Send request
                </button>
                <button
                  className="btn btn-small"
                  type="button"
                  onClick={() => setSelectedUser(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {message && <div className="alert">{message}</div>}
      {error && <div className="alert error">{error}</div>}

      {waiting.length > 0 && (
        <section className="social-card">
          <h2>Waiting for an answer</h2>
          <ul className="user-list">
            {waiting.map((item) => (
              <li className="user-row" key={item.id}>
                <span>
                  @{item.other_username} · {item.work_title}
                  <span className="text-muted"> · {item.concert_date}</span>
                </span>
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={isBusy}
                  onClick={() =>
                    runAction(
                      () => removeInvitation(item.id),
                      "Request cancelled.",
                    )
                  }
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="social-card">
        <h2>Concerts together</h2>
        {shared.length === 0 ? (
          <p className="text-muted">No shared concerts yet.</p>
        ) : (
          <ul className="user-list">
            {shared.map((item) => (
              <li className="user-row" key={item.id}>
                <span>
                  @{item.other_username} · {item.work_title}
                  <span className="text-muted"> · {item.concert_date}</span>
                </span>
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={isBusy}
                  title="Removes the link between you. The concert stays in both journals."
                  onClick={() =>
                    runAction(
                      () => removeInvitation(item.id),
                      "Link removed. The concert stays in your journal.",
                    )
                  }
                >
                  Unlink
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

export default SocialPage;
