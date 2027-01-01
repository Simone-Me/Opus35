import { useEffect, useState } from "react";
import { formatDay, t } from "../../lib/i18n";
import {
  deleteProfileNote,
  getProfileNotes,
  insertProfileNote,
} from "../../services/noteService";

const NOTE_MAX_LENGTH = 500;

function NotesTab({ userId }) {
  const [notes, setNotes] = useState([]);
  const [noteDraft, setNoteDraft] = useState("");
  const [isNotesLoading, setIsNotesLoading] = useState(true);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getProfileNotes(userId)
      .then(setNotes)
      .catch((loadError) => setError(loadError.message))
      .finally(() => setIsNotesLoading(false));
  }, [userId]);

  async function handleAddNote(event) {
    event.preventDefault();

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
        userId,
        note: normalizedNote,
      });
      setNoteDraft("");
      setNotes(await getProfileNotes(userId));
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSavingNote(false);
    }
  }

  async function handleDeleteNote(noteId) {
    try {
      await deleteProfileNote({
        userId,
        noteId,
      });
      setNotes(await getProfileNotes(userId));
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  return (
    <section className="profile-notes-section">
      <h2>{t("Personal notes")}</h2>
      {error && <div className="alert error">{t(error)}</div>}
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
  );
}

export default NotesTab;
