import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import IconBell from "~icons/streamline-ultimate/alarm-bell-ring";
import {
  markInvitationAnswersSeen,
  respondToInvitation,
} from "../services/socialService";

function describeConcert(details) {
  return [details?.date, details?.place, details?.orchestra, details?.conductor]
    .filter(Boolean)
    .join(" · ");
}

function NotificationBell({
  invitations,
  isOpen,
  onToggle,
  onRefresh,
  onJournalChange,
}) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const pending = invitations.filter(
    (item) => item.direction === "received" && item.status === "pending",
  );
  const answers = invitations.filter(
    (item) => item.direction === "sent" && item.status !== "pending",
  );
  const unseenCount =
    pending.length + answers.filter((item) => !item.answer_seen).length;

  const hasUnseenAnswers = answers.some((item) => !item.answer_seen);

  useEffect(() => {
    if (!isOpen || !hasUnseenAnswers) {
      return undefined;
    }

    const marking = markInvitationAnswersSeen().catch((seenError) =>
      console.warn("Unable to mark notifications as seen", seenError),
    );

    // Reload on closing, so new answers stay highlighted while being read.
    return () => {
      marking.then(onRefresh);
    };
  }, [isOpen, hasUnseenAnswers, onRefresh]);

  async function handleRespond(invitation, accept, replace) {
    setBusyId(invitation.id);
    setError("");

    try {
      await respondToInvitation({
        invitationId: invitation.id,
        accept,
        replace,
      });

      if (accept) {
        onJournalChange();
      }
    } catch (respondError) {
      setError(respondError.message);
    } finally {
      await onRefresh();
      setBusyId(null);
    }
  }

  return (
    <div className="notification-area">
      <button
        type="button"
        className="icon-btn"
        aria-expanded={isOpen}
        aria-label={
          unseenCount > 0
            ? `Notifications, ${unseenCount} new`
            : "Notifications"
        }
        onClick={onToggle}
      >
        <IconBell aria-hidden="true" height="18" width="18" />
        {unseenCount > 0 && (
          <span className="notification-badge" aria-hidden="true">
            {unseenCount > 9 ? "9+" : unseenCount}
          </span>
        )}
      </button>

      {isOpen && (
        <section className="notification-panel" aria-label="Notifications">
          <h2>Notifications</h2>
          {error && <div className="alert error">{error}</div>}

          {pending.length === 0 && answers.length === 0 && (
            <p className="text-muted">
              Nothing yet. Concert invitations will appear here.
            </p>
          )}

          <ul className="notification-list">
            {pending.map((item) => {
              const hasConflict =
                item.my_concert_date &&
                item.my_concert_date !== item.concert_date;

              return (
                <li className="notification-item is-new" key={item.id}>
                  <p>
                    <strong>@{item.other_username}</strong> says you attended{" "}
                    <strong>{item.work_title}</strong> ({item.composer_name})
                    together. Add it to your journal?
                  </p>
                  <p className="text-muted">{describeConcert(item.details)}</p>
                  {hasConflict && (
                    <p className="notification-warning">
                      You already logged this work on {item.my_concert_date}.
                      Your journal holds one concert per work, so accepting
                      replaces that entry and its comment.
                    </p>
                  )}
                  <div className="notification-actions">
                    <button
                      type="button"
                      className="btn btn-small btn-primary"
                      disabled={busyId !== null}
                      onClick={() =>
                        handleRespond(item, true, Boolean(hasConflict))
                      }
                    >
                      {hasConflict ? "Replace and accept" : "Accept"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={busyId !== null}
                      onClick={() => handleRespond(item, false, false)}
                    >
                      Decline
                    </button>
                  </div>
                </li>
              );
            })}

            {answers.slice(0, 10).map((item) => (
              <li
                className={`notification-item ${item.answer_seen ? "" : "is-new"}`}
                key={item.id}
              >
                <p>
                  <strong>@{item.other_username}</strong>{" "}
                  {item.status === "accepted" ? "accepted" : "declined"} your
                  invitation for <strong>{item.work_title}</strong>.
                </p>
                <p className="text-muted">{item.concert_date}</p>
              </li>
            ))}
          </ul>

          <Link className="notification-more" to="/social">
            Open Social
          </Link>
        </section>
      )}
    </div>
  );
}

export default NotificationBell;
