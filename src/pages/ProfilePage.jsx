import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import CategoryModal from "../components/CategoryModal";
import {
  CATEGORIES,
  DETAILED_CATEGORIES,
  PROFILE_TABS,
} from "../lib/categories";
import { getConcertCompanions } from "../lib/companions";
import { getConcerts, getConcertStatus } from "../lib/concerts";
import {
  getUserLogs,
  removeConcert,
  removeUserLogCategory,
} from "../services/logService";
import {
  deleteProfileNote,
  getProfileNotes,
  insertProfileNote,
} from "../services/noteService";
import { saveCategoryWithInvites } from "../services/socialService";
import { formatDay, msg, t } from "../lib/i18n";

const NOTE_MAX_LENGTH = 500;

function getComposerName(work) {
  const composer = work?.composers;

  if (Array.isArray(composer)) {
    return composer[0]?.name || t("Unknown composer");
  }

  return composer?.name || t("Unknown composer");
}

const STATUS_LABELS = {
  scheduled: msg("Scheduled"),
  toConfirm: msg("To confirm"),
};

function getRowLabel(row) {
  return (
    (row.category === "heard" && STATUS_LABELS[getConcertStatus(row.details)]) ||
    CATEGORIES[row.category]?.label ||
    row.category
  );
}

function ProfilePage() {
  const { user, social, journalVersion, refreshEvenings } =
    useOutletContext();
  const [logs, setLogs] = useState([]);
  const [notes, setNotes] = useState([]);
  const [noteDraft, setNoteDraft] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [isLoading, setIsLoading] = useState(false);
  const [isNotesLoading, setIsNotesLoading] = useState(false);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [error, setError] = useState("");
  const [modalState, setModalState] = useState({
    isOpen: false,
    category: null,
    workId: null,
    workTitle: "",
    initialValues: {},
  });

  useEffect(() => {
    async function loadLogs() {
      if (!user?.id) {
        setLogs([]);
        setNotes([]);
        return;
      }

      setIsLoading(true);
      setIsNotesLoading(true);

      try {
        const [logsData, notesData] = await Promise.all([
          getUserLogs(user.id),
          getProfileNotes(user.id),
        ]);

        setLogs(logsData);
        setNotes(notesData);
      } catch (loadError) {
        setError(loadError.message);
      } finally {
        setIsLoading(false);
        setIsNotesLoading(false);
      }
    }

    loadLogs();
  }, [user?.id, journalVersion]);

  const rows = useMemo(() => {
    if (activeTab === "notes") {
      return [];
    }

    const expandedRows = [];

    logs.forEach((log) => {
      const categories = log.categories || [];
      // Scheduled concerts are saved in the "heard" category.
      const tabCategory = activeTab === "scheduled" ? "heard" : activeTab;
      const scopedCategories =
        activeTab === "all"
          ? categories
          : categories.filter((category) => category === tabCategory);

      scopedCategories.forEach((category) => {
        // One row per concert, one row for every other category.
        const entries =
          category === "heard"
            ? getConcerts(log).filter((concert) => {
                const isAttended = getConcertStatus(concert) === "attended";
                return (
                  activeTab === "all" || isAttended === (activeTab === "heard")
                );
              })
            : [log.details?.[category] || {}];

        entries.forEach((details, index) => {
          expandedRows.push({
            id: `${log.id}:${category}:${details.id || index}`,
            logId: log.id,
            workId: log.work_id,
            category,
            details,
            createdAt: log.created_at,
            updatedAt: log.updated_at,
            work: log.works,
          });
        });
      });
    });

    if (activeTab === "scheduled") {
      return expandedRows.sort((left, right) =>
        (left.details.date || "").localeCompare(right.details.date || ""),
      );
    }

    return expandedRows.sort(
      (left, right) =>
        new Date(right.updatedAt).getTime() -
        new Date(left.updatedAt).getTime(),
    );
  }, [logs, activeTab]);

  async function refreshLogs() {
    if (!user?.id) {
      return;
    }

    const data = await getUserLogs(user.id);
    setLogs(data);
  }

  async function refreshNotes() {
    if (!user?.id) {
      return;
    }

    const data = await getProfileNotes(user.id);
    setNotes(data);
  }

  async function handleDelete(row) {
    if (!user?.id) {
      return;
    }

    try {
      if (row.category === "heard") {
        await removeConcert({
          userId: user.id,
          workId: row.workId,
          concertId: row.details.id,
        });
      } else {
        await removeUserLogCategory({
          userId: user.id,
          workId: row.workId,
          category: row.category,
        });
      }
      await Promise.all([refreshLogs(), refreshEvenings()]);
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  async function handleEditSave(values, invitees) {
    if (!user?.id || !modalState.workId || !modalState.category) {
      return;
    }

    setError("");

    try {
      const inviteError = await saveCategoryWithInvites({
        userId: user.id,
        workId: modalState.workId,
        category: modalState.category,
        details: values,
        invitees,
      });
      setModalState({
        isOpen: false,
        category: null,
        workId: null,
        workTitle: "",
        initialValues: {},
      });
      setError(inviteError);
      await Promise.all([
        refreshLogs(),
        social.refresh(),
        refreshEvenings(),
      ]);
    } catch (saveError) {
      setError(saveError.message);
    }
  }

  async function handleAddNote(event) {
    event.preventDefault();

    if (!user?.id) {
      return;
    }

    const normalizedNote = noteDraft.trim();

    if (!normalizedNote) {
      setError(t("Write a note before saving."));
      return;
    }

    if (normalizedNote.length > NOTE_MAX_LENGTH) {
      setError(t("Note must be 500 characters or fewer."));
      return;
    }

    setError("");
    setIsSavingNote(true);

    try {
      await insertProfileNote({
        userId: user.id,
        note: normalizedNote,
      });
      setNoteDraft("");
      await refreshNotes();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSavingNote(false);
    }
  }

  async function handleDeleteNote(noteId) {
    if (!user?.id) {
      return;
    }

    try {
      await deleteProfileNote({
        userId: user.id,
        noteId,
      });
      await refreshNotes();
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  function getDetailsPreview(row) {
    if (!DETAILED_CATEGORIES.includes(row.category)) {
      return t("Flag only");
    }

    const details = row.details || {};
    // Only plain text fields: "vocals" is a list and has its own editor.
    const values = Object.entries(details)
      .filter(
        ([key, value]) => key !== "id" && typeof value === "string" && value,
      )
      .map(([key, value]) =>
        key.toLowerCase().includes("date") ? formatDay(value) : value,
      )
      .slice(0, 3);

    if (row.category === "heard") {
      const companions = getConcertCompanions(
        social.invitations,
        row.workId,
        details.date,
      ).map(
        (item) =>
          `@${item.other_username}${item.status === "pending" ? t(" (waiting)") : ""}`,
      );

      if (companions.length > 0) {
        values.push(t("with {names}", { names: companions.join(", ") }));
      }
    }

    if (values.length === 0) {
      return t("No details yet");
    }

    return values.join(" · ");
  }

  if (!user) {
    return (
      <main className="page">
        <h1>{t("User profile")}</h1>
        <p className="text-muted">{t("Sign in to inspect and edit your marked pieces.")}</p>
      </main>
    );
  }

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>{t("User profile")}</h1>
          <p className="text-muted">{t("Inspect your pieces by tab and edit each category entry.")}</p>
        </div>
      </div>

      <p>
        <Link className="btn btn-small" to="/import">
          {t("Import concerts")}
        </Link>
      </p>

      <div className="tab-row" role="tablist" aria-label={t("Profile categories")}>
        {PROFILE_TABS.map((tab) => (
          <button
            key={tab.key}
            className={`tab-btn ${activeTab === tab.key ? "active" : ""}`}
            onClick={() => setActiveTab(tab.key)}
            role="tab"
            aria-selected={activeTab === tab.key}
          >
            {t(tab.label)}
          </button>
        ))}
      </div>

      {error && <div className="alert error">{t(error)}</div>}

      {activeTab === "notes" ? (
        <section className="profile-notes-section">
          <h2>{t("Personal notes")}</h2>
          <p className="text-muted">{t("Add quick private notes (up to 500 characters).")}</p>

          <form className="profile-note-form" onSubmit={handleAddNote}>
            <textarea
              className="textarea"
              maxLength={NOTE_MAX_LENGTH}
              placeholder={t("Write your note here")}
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
            />
            <div className="profile-note-form-row">
              <span className="text-muted">
                {noteDraft.trim().length}/{NOTE_MAX_LENGTH}
              </span>
              <button
                className="btn btn-small"
                type="submit"
                disabled={isSavingNote}
              >
                {isSavingNote ? t("Saving...") : t("Add note")}
              </button>
            </div>
          </form>

          {isNotesLoading ? (
            <div className="table-skeleton">
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line" />
            </div>
          ) : notes.length === 0 ? (
            <p className="text-muted">{t("No personal notes yet.")}</p>
          ) : (
            <ul className="profile-notes-list">
              {notes.map((note) => (
                <li className="profile-note-item" key={note.id}>
                  <p>{note.note}</p>
                  <div className="profile-note-meta">
                    <span className="text-muted">
                      {t("Updated {date}", { date: formatDay(note.updated_at) })}
                    </span>
                    <button
                      className="btn btn-small"
                      onClick={() => handleDeleteNote(note.id)}
                      type="button"
                    >{t("Delete note")}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : isLoading ? (
        <div className="table-skeleton">
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
        </div>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{t("Work")}</th>
              <th>{t("Composer")}</th>
              <th>{t("Category")}</th>
              <th>{t("Details")}</th>
              <th>{t("Updated")}</th>
              <th>{t("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.work?.title || t("Untitled work")}</td>
                <td>{getComposerName(row.work)}</td>
                <td>{t(getRowLabel(row))}</td>
                <td>{getDetailsPreview(row)}</td>
                <td>{formatDay(row.updatedAt)}</td>
                <td>
                  <div className="table-actions">
                    {DETAILED_CATEGORIES.includes(row.category) && (
                      <button
                        className="btn btn-small"
                        onClick={() =>
                          setModalState({
                            isOpen: true,
                            category: row.category,
                            workId: row.workId,
                            workTitle: row.work?.title || "",
                            initialValues: row.details || {},
                          })
                        }
                      >{t("Edit")}</button>
                    )}

                    <button
                      className="btn btn-small"
                      onClick={() => handleDelete(row)}
                    >{t("Delete")}</button>
                  </div>
                </td>
              </tr>
            ))}

            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="text-muted">{t("No entries in this tab yet.")}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <CategoryModal
        isOpen={modalState.isOpen}
        category={modalState.category}
        workId={modalState.workId}
        invitations={social.invitations}
        hasUsername={Boolean(social.username)}
        workTitle={modalState.workTitle}
        initialValues={modalState.initialValues}
        onClose={() =>
          setModalState({
            isOpen: false,
            category: null,
            workId: null,
            workTitle: "",
            initialValues: {},
          })
        }
        onSave={handleEditSave}
      />
    </main>
  );
}

export default ProfilePage;
