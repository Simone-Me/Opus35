import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import CategoryModal from "../components/CategoryModal";
import EveningEditor from "../components/EveningEditor";
import ArtistsTab from "../components/profile/ArtistsTab";
import FavoriteCities from "../components/profile/FavoriteCities";
import EveningsTab from "../components/profile/EveningsTab";
import NotesTab from "../components/profile/NotesTab";
import WorksTab from "../components/profile/WorksTab";
import { getRenameChanges } from "../lib/artists";
import { PROFILE_TABS } from "../lib/categories";
import { getConcertCompanions } from "../lib/companions";
import { getAllEvenings, getEveningChanges } from "../lib/concerts";
import { t } from "../lib/i18n";
import {
  applyConcertChanges,
  getUserLogs,
  removeConcert,
  removeRecord,
  removeUserLogCategory,
} from "../services/logService";
import { saveCategoryWithInvites } from "../services/socialService";

function ProfilePage() {
  const { user, social, journalVersion, refreshEvenings } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  // { category, workId, workTitle, initialValues } or null.
  const [editedEntry, setEditedEntry] = useState(null);
  const [editedEvening, setEditedEvening] = useState(null);
  const userId = user?.id;
  const activeTab =
    PROFILE_TABS.find((tab) => tab.key === searchParams.get("tab"))?.key ||
    "works";

  const loadLogs = useCallback(async () => {
    if (!userId) {
      return;
    }

    try {
      setLogs(await getUserLogs(userId));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs, journalVersion]);

  const evenings = useMemo(() => getAllEvenings(logs), [logs]);

  // Every change ends by reading the journal again.
  async function change(action) {
    setError("");

    try {
      await action();
    } catch (changeError) {
      setError(changeError.message);
    }

    await Promise.all([loadLogs(), refreshEvenings()]);
  }

  function handleRemoveEntry(log, category, details) {
    return change(() => {
      if (category === "heard") {
        return removeConcert({
          userId,
          workId: log.work_id,
          concertId: details.id,
        });
      }

      return category === "bought"
        ? removeRecord({ userId, workId: log.work_id, recordId: details.id })
        : removeUserLogCategory({ userId, workId: log.work_id, category });
    });
  }

  function handleRemoveEvening(evening) {
    return change(() =>
      applyConcertChanges({
        userId,
        changes: evening.works.map(({ workId, concertId }) => ({
          workId,
          removeId: concertId,
        })),
      }),
    );
  }

  async function handleSaveEvening(evening) {
    await applyConcertChanges({
      userId,
      changes: getEveningChanges(evening, editedEvening.works),
    });
    setEditedEvening(null);
    await Promise.all([loadLogs(), refreshEvenings()]);
  }

  async function handleSaveEntry(values, invitees) {
    await change(async () => {
      const inviteError = await saveCategoryWithInvites({
        userId,
        workId: editedEntry.workId,
        category: editedEntry.category,
        details: values,
        invitees,
      });
      setEditedEntry(null);
      setError(inviteError);
      await social.refresh();
    });
  }

  function getCompanions(workId, date) {
    const names = getConcertCompanions(social.invitations, workId, date).map(
      (item) =>
        `@${item.other_username}${item.status === "pending" ? t(" (waiting)") : ""}`,
    );
    return names.length > 0
      ? t("with {names}", { names: names.join(", ") })
      : "";
  }

  if (!user) {
    return (
      <main className="page">
        <h1>{t("User profile")}</h1>
        <p className="text-muted">
          {t("Sign in to inspect and edit your marked pieces.")}
        </p>
      </main>
    );
  }

  const eveningActions = {
    onEdit: setEditedEvening,
    onRemove: handleRemoveEvening,
  };

  return (
    <main className="page">
      <div className="profile-head">
        <h1>{t("User profile")}</h1>
        <Link className="btn btn-small" to="/import">
          {t("Import")}
        </Link>
      </div>

      <FavoriteCities key={user.id} user={user} />

      <div
        className="tab-row"
        role="tablist"
        aria-label={t("Profile categories")}
      >
        {PROFILE_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`tab-btn ${activeTab === tab.key ? "active" : ""}`}
            onClick={() => setSearchParams({ tab: tab.key }, { replace: true })}
            role="tab"
            aria-selected={activeTab === tab.key}
          >
            {t(tab.label)}
          </button>
        ))}
      </div>

      {error && <div className="alert error">{t(error)}</div>}

      {activeTab === "notes" ? (
        <NotesTab userId={userId} />
      ) : isLoading ? (
        <div className="table-skeleton">
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
        </div>
      ) : activeTab === "works" ? (
        <WorksTab
          logs={logs}
          getCompanions={getCompanions}
          onEdit={(log, category, details) =>
            setEditedEntry({
              category,
              workId: log.work_id,
              workTitle: log.works?.title || "",
              initialValues: details,
            })
          }
          onRemove={handleRemoveEntry}
        />
      ) : activeTab === "evenings" ? (
        <EveningsTab logs={logs} evenings={evenings} {...eveningActions} />
      ) : (
        <ArtistsTab
          evenings={evenings}
          onRename={(artist, name) =>
            change(() =>
              applyConcertChanges({
                userId,
                changes: getRenameChanges(logs, artist, name),
              }),
            )
          }
          {...eveningActions}
        />
      )}

      {editedEvening && (
        <EveningEditor
          evening={editedEvening}
          title={t("Edit concert")}
          saveLabel={t("Save")}
          onClose={() => setEditedEvening(null)}
          onSave={handleSaveEvening}
        />
      )}

      <CategoryModal
        isOpen={Boolean(editedEntry)}
        {...editedEntry}
        invitations={social.invitations}
        hasUsername={Boolean(social.username)}
        onClose={() => setEditedEntry(null)}
        onSave={handleSaveEntry}
      />
    </main>
  );
}

export default ProfilePage;
