import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import IconBell from "~icons/streamline-ultimate/alarm-bell-ring";
import { applyConcertChanges } from "../services/logService";
import {
  markInvitationAnswersSeen,
  removeInvitation,
  respondToInvitation,
} from "../services/socialService";
import { getEveningChanges, toDayKey } from "../lib/concerts";
import { formatDay, t, tRich } from "../lib/i18n";

import EveningEditor from "./EveningEditor";
import CatalogNotices from "./CatalogNotices";
import EveningQuestion from "./EveningQuestion";

function describeConcert(details) {
  return [formatDay(details?.date), details?.place, details?.orchestra, details?.conductor]
    .filter(Boolean)
    .join(" · ");
}

function NotificationBell({
  userId,
  evenings,
  invitations,
  catalog,
  onCatalogRefresh,
  isOpen,
  onToggle,
  onRefresh,
  onJournalChange,
}) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [correcting, setCorrecting] = useState(null);

  const pending = invitations.filter(
    (item) => item.direction === "received" && item.status === "pending",
  );
  const answers = invitations.filter(
    (item) => item.direction === "sent" && item.status !== "pending",
  );
  const catalogCount =
    catalog.answers.length + (catalog.openCount > 0 ? 1 : 0);
  const unseenCount =
    evenings.length +
    catalogCount +
    pending.length +
    answers.filter((item) => !item.answer_seen).length;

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

  async function handleRespond(invitation, accept) {
    setBusyId(invitation.id);
    setError("");

    try {
      await respondToInvitation({
        invitationId: invitation.id,
        accept,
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

  async function saveEvening(changes) {
    await applyConcertChanges({ userId, changes });
    onJournalChange();
  }

  async function answerEvening(evening, action) {
    setBusyId(evening.id);
    setError("");

    try {
      await action();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusyId(null);
    }
  }

  function handleConfirm(evening) {
    return answerEvening(evening, () =>
      saveEvening(
        evening.works.map(({ workId, concertId }) => ({
          workId,
          concert: { id: concertId },
        })),
      ),
    );
  }

  function handleMissed(evening) {
    return answerEvening(evening, async () => {
      await saveEvening(
        evening.works.map(({ workId, concertId }) => ({
          workId,
          removeId: concertId,
        })),
      );

      // Friends keep the concert; it is no longer one attended together.
      const workIds = new Set(evening.works.map((work) => work.workId));
      const links = invitations.filter(
        (item) =>
          item.status === "accepted" &&
          item.concert_date === evening.date &&
          workIds.has(item.work_id),
      );
      await Promise.all(links.map((item) => removeInvitation(item.id)));
      await onRefresh();
    });
  }

  return (
    <div className="notification-area">
      {correcting && (
        <EveningEditor
          evening={correcting}
          title={t("Correct the program")}
          saveLabel={t("Save and confirm")}
          onClose={() => setCorrecting(null)}
          onSave={async (evening) => {
            await saveEvening(getEveningChanges(evening, correcting.works));
            setCorrecting(null);
          }}
        />
      )}
      <button
        type="button"
        className="icon-btn"
        aria-expanded={isOpen}
        aria-label={
          unseenCount > 0
            ? t("Notifications, {count} new", { count: unseenCount })
            : t("Notifications")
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
        <section className="notification-panel" aria-label={t("Notifications")}>
          <h2>{t("Notifications")}</h2>
          {error && <div className="alert error">{t(error)}</div>}

          {evenings.length + catalogCount + pending.length + answers.length ===
            0 && (
            <p className="text-muted">{t("Nothing yet. Concert invitations and concerts to confirm will appear here.")}</p>
          )}

          <ul className="notification-list">
            <CatalogNotices
              userId={userId}
              catalog={catalog}
              onRefresh={onCatalogRefresh}
              onJournalChange={onJournalChange}
            />
            {evenings.map((evening) => (
              <EveningQuestion
                key={evening.id}
                evening={evening}
                isDisabled={busyId !== null}
                onConfirm={() => handleConfirm(evening)}
                onCorrect={() => setCorrecting(evening)}
                onMissed={() => handleMissed(evening)}
              />
            ))}
            {pending.map((item) => {
              return (
                <li className="notification-item is-new" key={item.id}>
                  <p>
                    {tRich(
                      item.concert_date > toDayKey()
                        ? "<b>@{name}</b> invites you to <b>{work}</b> ({composer}). Add it to your journal?"
                        : "<b>@{name}</b> says you attended <b>{work}</b> ({composer}) together. Add it to your journal?",
                      { b: <strong /> },
                      {
                        name: item.other_username,
                        work: item.work_title,
                        composer: item.composer_name,
                      },
                    )}
                  </p>
                  <p className="text-muted">{describeConcert(item.details)}</p>
                  <div className="notification-actions">
                    <button
                      type="button"
                      className="btn btn-small btn-primary"
                      disabled={busyId !== null}
                      onClick={() => handleRespond(item, true)}
                    >{t("Accept")}</button>
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={busyId !== null}
                      onClick={() => handleRespond(item, false)}
                    >{t("Decline")}</button>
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
                  {tRich(
                    item.status === "accepted"
                      ? "<b>@{name}</b> accepted your invitation for <b>{work}</b>."
                      : "<b>@{name}</b> declined your invitation for <b>{work}</b>.",
                    { b: <strong /> },
                    { name: item.other_username, work: item.work_title },
                  )}
                </p>
                <p className="text-muted">{formatDay(item.concert_date)}</p>
              </li>
            ))}
          </ul>

          <Link className="notification-more" to="/social">{t("Open Social")}</Link>
        </section>
      )}
    </div>
  );
}

export default NotificationBell;
