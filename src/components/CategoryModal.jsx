import { useMemo, useState } from "react";
import IconStreamlineUltimateArrowButtonRight1 from "~icons/streamline-ultimate/arrow-button-right-1";
import IconStreamlineUltimateMultipleUsers1 from "~icons/streamline-ultimate/multiple-users-1";
import { getConcertCompanions } from "../lib/companions";
import { getConcertStatus } from "../lib/concerts";
import CompanionField from "./CompanionField";
import { formatDay, msg, t } from "../lib/i18n";

const DEFAULT_PLACE_OPTIONS = ["Philharmonie de Paris", "Opera de Paris"];
const VOCAL_ROLE_OPTIONS = [
  msg("Choir"),
  msg("Solo"),
  msg("Soprano"),
  msg("Mezzo-soprano"),
  msg("Alto"),
  msg("Tenor"),
  msg("Baritone"),
  msg("Bass"),
  msg("Countertenor"),
  msg("Other"),
];

const FORM_FIELDS = {
  heard: [
    { name: "date", label: msg("Date"), type: "date" },
    { name: "place", label: msg("Place"), type: "place" },
    { name: "orchestra", label: msg("Orchestra"), type: "text" },
    { name: "conductor", label: msg("Conductor"), type: "text" },
  ],
  bought: [
    { name: "dateBought", label: msg("Date acquired"), type: "date" },
    { name: "recordingDate", label: msg("Recording date"), type: "date" },
    { name: "place", label: msg("Place"), type: "place" },
    { name: "conductor", label: msg("Director"), type: "text" },
    { name: "orchestra", label: msg("Orchestra"), type: "text" },
    { name: "comment", label: msg("Record / comment"), type: "textarea" },
  ],
};

function createVocalLine(line = {}) {
  return {
    id: line.id || `vocal-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    role: line.role || "Choir",
    name: line.name || "",
  };
}

function normalizeVocals(vocalsValue) {
  if (!Array.isArray(vocalsValue)) {
    return [];
  }

  return vocalsValue
    .map((item) => createVocalLine(item))
    .filter((item) => item.role || item.name);
}

function serializeVocals(vocalsValue) {
  return normalizeVocals(vocalsValue).map((item) => ({
    role: item.role || "Choir",
    name: item.name || "",
  }));
}

function CategoryModalForm({
  workId,
  category,
  workTitle,
  initialValues,
  onClose,
  onSave,
  onRemove,
  canRemove = false,
  placeOptions = [],
  invitations = [],
  hasUsername = false,
}) {
  const [values, setValues] = useState(() => ({
    ...(initialValues || {}),
    vocals: normalizeVocals(initialValues?.vocals),
  }));
  const [invitees, setInvitees] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isChoirOpen, setIsChoirOpen] = useState(values.vocals.length > 0);
  const [isStageDirectorOpen, setIsStageDirectorOpen] = useState(
    Boolean(values.stageDirector),
  );
  const [isCommentOpen, setIsCommentOpen] = useState(Boolean(values.comment));
  const fields = useMemo(() => FORM_FIELDS[category] || [], [category]);
  const mergedPlaceOptions = useMemo(
    () =>
      Array.from(new Set([...DEFAULT_PLACE_OPTIONS, ...placeOptions])).sort(
        (left, right) => left.localeCompare(right),
      ),
    [placeOptions],
  );

  function updateValue(name, value) {
    setValues((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function addVocalLine() {
    setIsChoirOpen(true);
    setValues((previous) => ({
      ...previous,
      vocals: [...normalizeVocals(previous.vocals), createVocalLine()],
    }));
  }

  function updateVocalLine(index, name, value) {
    setValues((previous) => {
      const vocals = normalizeVocals(previous.vocals);
      const next = [...vocals];
      next[index] = {
        ...next[index],
        [name]: value,
      };

      return {
        ...previous,
        vocals: next,
      };
    });
  }

  function removeVocalLine(index) {
    setValues((previous) => {
      const vocals = normalizeVocals(previous.vocals);
      const next = vocals.filter((_, currentIndex) => currentIndex !== index);

      return {
        ...previous,
        vocals: next,
      };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSaving(true);

    const details = { ...values };

    if (category === "heard") {
      details.vocals = serializeVocals(values.vocals);
    } else {
      delete details.vocals;
    }

    // Invitations need a date: drop them if it was cleared afterwards.
    await onSave(details, values.date ? invitees : []);
    setIsSaving(false);
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal-card">
        <h2>{category === "heard" ? t("Concert details") : t("Record details")}</h2>
        <p className="text-muted">{workTitle}</p>

        <form onSubmit={handleSubmit}>
          {category === "heard" ? (
            <div className="heard-details-grid">
              <label className="form-field">
                <span>{t("Date")}</span>
                <input
                  className="input"
                  type="date"
                  value={values.date || ""}
                  onChange={(event) => updateValue("date", event.target.value)}
                />
                {getConcertStatus({ date: values.date }) === "scheduled" && (
                  <span className="text-muted">
                    {t(
                      "Future date: it is saved as scheduled. The day after, the bell asks you to confirm it.",
                    )}
                  </span>
                )}
              </label>

              <label className="form-field">
                <span>{t("Place")}</span>
                <input
                  className="input"
                  list="heard-place-options"
                  value={values.place || ""}
                  onChange={(event) => updateValue("place", event.target.value)}
                  placeholder={t("Choose or type a place")}
                />
                <datalist id="heard-place-options">
                  {mergedPlaceOptions.map((place) => (
                    <option key={place} value={place} />
                  ))}
                </datalist>
              </label>

              <label className="form-field">
                <span>{t("Orchestra")}</span>
                <input
                  className="input"
                  type="text"
                  value={values.orchestra || ""}
                  onChange={(event) =>
                    updateValue("orchestra", event.target.value)
                  }
                />
              </label>

              <label className="form-field heard-director-field">
                <span>{t("Conductor")}</span>
                <input
                  className="input"
                  type="text"
                  value={values.conductor || ""}
                  onChange={(event) =>
                    updateValue("conductor", event.target.value)
                  }
                />
              </label>

              <div className="form-field heard-choir-field">
                <div className="heard-field-head">
                  <span>
                    {t("Choir")}{" "}
                    <IconStreamlineUltimateMultipleUsers1
                      aria-hidden="true"
                      height="16"
                      width="16"
                    />
                  </span>
                  <button
                    className="btn btn-small heard-symbol-btn"
                    type="button"
                    onClick={addVocalLine}
                    aria-label={t("Add choir line")}
                  >
                    <IconStreamlineUltimateArrowButtonRight1
                      aria-hidden="true"
                      height="16"
                      width="16"
                    />
                  </button>
                </div>

                {isChoirOpen && (
                  <div className="choir-section">
                    <div className="choir-grid">
                      {normalizeVocals(values.vocals).map((line, index) => (
                        <div className="choir-row" key={line.id}>
                          <select
                            className="select"
                            value={line.role || "Choir"}
                            onChange={(event) =>
                              updateVocalLine(index, "role", event.target.value)
                            }
                          >
                            {VOCAL_ROLE_OPTIONS.map((role) => (
                              <option key={role} value={role}>
                                {t(role)}
                              </option>
                            ))}
                          </select>

                          <input
                            className="input"
                            maxLength={140}
                            placeholder={t("Name(s) of singer, soloist, or choir")}
                            type="text"
                            value={line.name || ""}
                            onChange={(event) =>
                              updateVocalLine(index, "name", event.target.value)
                            }
                          />

                          <button
                            className="btn btn-small"
                            type="button"
                            onClick={() => removeVocalLine(index)}
                          >{t("Remove")}</button>
                        </div>
                      ))}

                      {normalizeVocals(values.vocals).length === 0 && (
                        <p className="text-muted">{t("Click the arrow icon to add one or more lines.")}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <CompanionField
                concertDate={values.date}
                companions={getConcertCompanions(
                  invitations,
                  workId,
                  values.date,
                )}
                invitees={invitees}
                onChange={setInvitees}
                hasUsername={hasUsername}
              />

              <div className="form-field heard-metteur-field">
                <div className="heard-field-head">
                  <span>{t("Stage director")}</span>
                  <button
                    className="btn btn-small heard-symbol-btn"
                    type="button"
                    onClick={() =>
                      setIsStageDirectorOpen((previous) => !previous)
                    }
                    aria-label={t("Toggle stage director input")}
                  >
                    <IconStreamlineUltimateArrowButtonRight1
                      aria-hidden="true"
                      height="16"
                      width="16"
                    />
                  </button>
                </div>

                {isStageDirectorOpen && (
                  <input
                    className="input"
                    type="text"
                    value={values.stageDirector || ""}
                    placeholder={t("Name of stage director")}
                    onChange={(event) =>
                      updateValue("stageDirector", event.target.value)
                    }
                  />
                )}
              </div>

              <div className="form-field heard-comment-field">
                <div className="heard-field-head">
                  <span>{t("Comment")}</span>
                  <button
                    className="btn btn-small heard-symbol-btn"
                    type="button"
                    onClick={() => setIsCommentOpen((previous) => !previous)}
                    aria-label={t("Toggle comment input")}
                  >
                    <IconStreamlineUltimateArrowButtonRight1
                      aria-hidden="true"
                      height="16"
                      width="16"
                    />
                  </button>
                </div>

                {isCommentOpen && (
                  <textarea
                    className="textarea"
                    value={values.comment || ""}
                    placeholder={t("Any note about this performance")}
                    onChange={(event) =>
                      updateValue("comment", event.target.value)
                    }
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="form-grid">
              {fields.map((field) => (
                <label className="form-field" key={field.name}>
                  <span>{t(field.label)}</span>
                  {field.type === "textarea" ? (
                    <textarea
                      className="textarea"
                      value={values[field.name] || ""}
                      onChange={(event) =>
                        updateValue(field.name, event.target.value)
                      }
                    />
                  ) : field.type === "place" ? (
                    <>
                      <input
                        className="input"
                        list={`${category}-place-options`}
                        value={values[field.name] || ""}
                        onChange={(event) =>
                          updateValue(field.name, event.target.value)
                        }
                        placeholder={t("Choose or type a place")}
                      />
                      <datalist id={`${category}-place-options`}>
                        {mergedPlaceOptions.map((place) => (
                          <option key={place} value={place} />
                        ))}
                      </datalist>
                    </>
                  ) : (
                    <input
                      className="input"
                      type={field.type}
                      value={values[field.name] || ""}
                      onChange={(event) =>
                        updateValue(field.name, event.target.value)
                      }
                    />
                  )}
                </label>
              ))}
            </div>
          )}

          <div className="modal-actions">
            {canRemove && (
              <button type="button" className="btn" onClick={() => onRemove(values)}>
                {category === "heard" ? t("Remove concert") : t("Remove category")}
              </button>
            )}
            <button type="button" className="btn" onClick={onClose}>{t("Cancel")}</button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSaving}
            >
              {isSaving ? t("Saving...") : t("Save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ConcertList({ workTitle, concerts, onSelect, onClose }) {
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal-card">
        <h2>{t("Your concerts")}</h2>
        <p className="text-muted">{workTitle}</p>
        <ul className="user-list">
          {concerts.map((concert) => (
            <li className="user-row" key={concert.id}>
              <span>
                {[
                  concert.date ? formatDay(concert.date) : t("No date"),
                  concert.place,
                  concert.orchestra,
                  getConcertStatus(concert) !== "attended" && t("Scheduled"),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => onSelect(concert)}
              >{t("Edit")}</button>
            </li>
          ))}
        </ul>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>{t("Close")}</button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSelect({})}
          >{t("Add another concert")}</button>
        </div>
      </div>
    </div>
  );
}

function ConcertModal({ concerts, ...props }) {
  const [selected, setSelected] = useState(concerts.length === 0 ? {} : null);

  if (!selected) {
    return (
      <ConcertList
        workTitle={props.workTitle}
        concerts={concerts}
        onSelect={setSelected}
        onClose={props.onClose}
      />
    );
  }

  return (
    <CategoryModalForm
      {...props}
      initialValues={selected}
      canRemove={Boolean(selected.id)}
    />
  );
}

// Mounted only while open, so every opening starts from fresh values.
// With "concerts" the user first picks which one to edit, or adds another.
function CategoryModal({ isOpen, concerts, ...props }) {
  if (!isOpen || !FORM_FIELDS[props.category]) {
    return null;
  }

  return props.category === "heard" && concerts ? (
    <ConcertModal {...props} concerts={concerts} />
  ) : (
    <CategoryModalForm {...props} />
  );
}

export default CategoryModal;
