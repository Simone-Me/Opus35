import { useState } from "react";
import { createPortal } from "react-dom";
import { formatDay, msg, t } from "../lib/i18n";
import WorkPicker from "./WorkPicker";

const TEXT_FIELDS = [
  { name: "place", label: msg("Place") },
  { name: "orchestra", label: msg("Orchestra") },
  { name: "conductor", label: msg("Conductor") },
  { name: "stageDirector", label: msg("Stage director") },
];

// Edits one evening with all its works. Used to review imports and to correct
// the program of a concert that has just taken place.
function EveningEditor({ evening, title, saveLabel, onSave, onClose }) {
  const [draft, setDraft] = useState(evening);
  const [isPicking, setIsPicking] = useState(evening.works.length === 0);
  const [pickerQuery, setPickerQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  function update(name, value) {
    setDraft((previous) => ({ ...previous, [name]: value }));
  }

  function removeWork(workId) {
    update(
      "works",
      draft.works.filter((work) => work.workId !== workId),
    );
  }

  function addWork(work) {
    update("works", [
      ...draft.works,
      {
        workId: work.id,
        title: work.title,
        composerName: work.composer.name,
        isSure: true,
      },
    ]);
  }

  function confirmWork(workId) {
    update(
      "works",
      draft.works.map((work) =>
        work.workId === workId ? { ...work, isSure: true } : work,
      ),
    );
  }

  function openPicker(query) {
    setPickerQuery(query);
    setIsPicking(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!draft.date) {
      setError(msg("Add the date of the concert."));
      return;
    }

    if (draft.works.length === 0) {
      setError(msg("Add at least one work."));
      return;
    }

    setError("");
    setIsSaving(true);

    try {
      await onSave({ ...draft, isYearGuessed: false, isNameGuessed: false });
    } catch (saveError) {
      setError(saveError.message);
      setIsSaving(false);
    }
  }

  // Outside of the header, whose blur would keep the window inside it.
  return createPortal(
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-card evening-editor">
        <h2>{title}</h2>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <label className="form-field">
              <span>{t("Date")}</span>
              <input
                className="input"
                type="date"
                value={draft.date || ""}
                onChange={(event) => update("date", event.target.value)}
              />
              {draft.isYearGuessed && draft.date === evening.date && (
                <span className="import-warning">
                  {t("The year was not written: check it.")}
                </span>
              )}
            </label>
            {draft.dateOptions?.length > 1 && (
              <div className="form-field">
                <span>{t("Which evening?")}</span>
                <div className="filter-chip-row">
                  {draft.dateOptions.map((date) => (
                    <button
                      type="button"
                      key={date}
                      className={`chip ${draft.date === date ? "active" : ""}`}
                      onClick={() => update("date", date)}
                    >
                      {formatDay(date)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {TEXT_FIELDS.map((field) => (
              <label className="form-field" key={field.name}>
                <span>{t(field.label)}</span>
                <input
                  className="input"
                  type="text"
                  maxLength={140}
                  value={draft[field.name] || ""}
                  onChange={(event) => update(field.name, event.target.value)}
                />
              </label>
            ))}
          </div>

          {draft.vocals?.length > 0 && (
            <>
              <h3>{t("Singers and soloists")}</h3>
              <div className="companion-chips">
                {draft.vocals.map((line, index) => (
                  <button
                    type="button"
                    className="companion-chip"
                    key={`${line.role}-${line.name}-${index}`}
                    aria-label={t("Remove {name}", { name: line.name })}
                    onClick={() =>
                      update(
                        "vocals",
                        draft.vocals.filter((_, position) => position !== index),
                      )
                    }
                  >
                    {t(line.role)}: {line.name} ×
                  </button>
                ))}
              </div>
            </>
          )}

          <h3>{t("Program")}</h3>
          <ul className="user-list">
            {draft.works.map((work) => (
              <li className="user-row" key={work.workId}>
                <span>
                  {work.title}
                  <span className="text-muted"> · {work.composerName}</span>
                  {work.isSure === false && (
                    <span className="import-warning">
                      {t('To check. Your text says: "{text}"', {
                        text: work.text,
                      })}
                    </span>
                  )}
                </span>
                <span className="user-row-actions">
                  {work.isSure === false && (
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() => confirmWork(work.workId)}
                    >
                      {t("Correct")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => removeWork(work.workId)}
                  >
                    {t("Remove")}
                  </button>
                </span>
              </li>
            ))}
          </ul>

          {draft.unknown?.length > 0 && (
            <>
              <h3>{t("Not found in the catalog")}</h3>
              <ul className="user-list">
                {draft.unknown.map((item) => (
                  <li className="user-row" key={item.text}>
                    <span>{item.text}</span>
                    <span className="user-row-actions">
                      <button
                        type="button"
                        className="btn btn-small"
                        onClick={() => openPicker(item.composerName)}
                      >
                        {t("Search")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-small"
                        onClick={() =>
                          update(
                            "unknown",
                            draft.unknown.filter((other) => other !== item),
                          )
                        }
                      >
                        {t("Ignore")}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="evening-picker">
            {isPicking ? (
              <WorkPicker
                key={pickerQuery}
                initialQuery={pickerQuery}
                excludedIds={new Set(draft.works.map((work) => work.workId))}
                onPick={addWork}
              />
            ) : (
              <button
                type="button"
                className="btn btn-small"
                onClick={() => openPicker("")}
              >
                {t("Add a work")}
              </button>
            )}
          </div>

          {error && <div className="alert error">{t(error)}</div>}

          <div className="modal-actions">
            <button type="button" className="btn" onClick={onClose}>
              {t("Cancel")}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSaving}
            >
              {isSaving ? t("Saving...") : saveLabel}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export default EveningEditor;
