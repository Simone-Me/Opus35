import { useState } from "react";
import IconStreamlineUltimateArrowButtonRight1 from "~icons/streamline-ultimate/arrow-button-right-1";
import { getConcertCompanions } from "../lib/companions";
import { getConcertStatus } from "../lib/concerts";
import { MUSIC_FIELDS, STAGING_FIELDS } from "../lib/eveningFields";
import { RECORD_FORMATS } from "../lib/records";
import CompanionField from "./CompanionField";
import NameField from "./NameField";
import SoloistLines from "./SoloistLines";
import { formatDay, msg, t } from "../lib/i18n";

const PLACE_FIELD = { name: "place", label: msg("Place") };
const FORM_FIELDS = {
  heard: [],
  bought: [
    { name: "format", label: msg("Format"), type: "format" },
    { name: "dateBought", label: msg("Date acquired"), type: "date" },
    { name: "recordingDate", label: msg("Recording date"), type: "date" },
    { name: "place", label: msg("Place"), type: "name" },
    { name: "conductor", label: msg("Director"), type: "name" },
    { name: "orchestra", label: msg("Orchestra"), type: "name" },
    { name: "comment", label: msg("Record / comment"), type: "textarea" },
  ],
};

function getNamedLines(lines) {
  return (lines || []).filter((line) => line.name?.trim());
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
  invitations = [],
  hasUsername = false,
}) {
  const [values, setValues] = useState(() => ({
    ...(initialValues || {}),
    vocals: initialValues?.vocals || [],
  }));
  const [invitees, setInvitees] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isStagingOpen, setIsStagingOpen] = useState(
    STAGING_FIELDS.some((field) => values[field.name]),
  );
  const [isCommentOpen, setIsCommentOpen] = useState(Boolean(values.comment));
  const fields = FORM_FIELDS[category] || [];

  function updateValue(name, value) {
    setValues((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function renderNameField({ name, label }) {
    return (
      <div className="form-field" key={name}>
        <span>{t(label)}</span>
        <NameField
          field={name}
          label={t(label)}
          value={values[name]}
          onChange={(value) => updateValue(name, value)}
        />
      </div>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSaving(true);

    const details = { ...values };

    if (category === "heard") {
      details.vocals = getNamedLines(values.vocals);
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

              {[PLACE_FIELD, ...MUSIC_FIELDS].map(renderNameField)}

              <div className="form-field heard-choir-field">
                <span>{t("Singers and soloists")}</span>
                <SoloistLines
                  lines={values.vocals}
                  onChange={(lines) => updateValue("vocals", lines)}
                />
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
                  <span>{t("Staging and dance")}</span>
                  <button
                    className="btn btn-small heard-symbol-btn"
                    type="button"
                    aria-expanded={isStagingOpen}
                    onClick={() => setIsStagingOpen((previous) => !previous)}
                    aria-label={t("Staging and dance")}
                  >
                    <IconStreamlineUltimateArrowButtonRight1
                      aria-hidden="true"
                      height="16"
                      width="16"
                    />
                  </button>
                </div>

                {isStagingOpen && (
                  <div className="form-grid">
                    {STAGING_FIELDS.map(renderNameField)}
                  </div>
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
              {fields.map((field) =>
                field.type === "name" ? (
                  renderNameField(field)
                ) : (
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
                    ) : field.type === "format" ? (
                      <select
                        className="select"
                        value={values.format || ""}
                        onChange={(event) =>
                          updateValue("format", event.target.value)
                        }
                      >
                        <option value="">{t("Not specified")}</option>
                        {RECORD_FORMATS.map((format) => (
                          <option key={format} value={format}>
                            {t(format)}
                          </option>
                        ))}
                      </select>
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
                ),
              )}
            </div>
          )}

          <div className="modal-actions">
            {canRemove && (
              <button type="button" className="btn" onClick={() => onRemove(values)}>
                {category === "heard" ? t("Remove concert") : t("Remove record")}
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

function describeEntry(entry, category) {
  const values =
    category === "heard"
      ? [
          entry.date ? formatDay(entry.date) : t("No date"),
          entry.place,
          entry.orchestra,
          getConcertStatus(entry) !== "attended" && t("Scheduled"),
        ]
      : [
          t(entry.format || "Record"),
          entry.orchestra,
          entry.conductor,
          entry.comment,
        ];
  return values.filter(Boolean).join(" · ");
}

function EntryList({ category, workTitle, entries, onSelect, onClose }) {
  const isConcert = category === "heard";

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true">
      <div className="modal-card">
        <h2>{isConcert ? t("Your concerts") : t("Your records")}</h2>
        <p className="text-muted">{workTitle}</p>
        <ul className="user-list">
          {entries.map((entry) => (
            <li className="user-row" key={entry.id}>
              <span>{describeEntry(entry, category)}</span>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => onSelect(entry)}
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
          >
            {isConcert ? t("Add another concert") : t("Add another record")}
          </button>
        </div>
      </div>
    </div>
  );
}

function EntryModal(props) {
  const { entries } = props;
  const [selected, setSelected] = useState(entries.length === 0 ? {} : null);

  return selected ? (
    <CategoryModalForm
      {...props}
      initialValues={selected}
      canRemove={Boolean(selected.id)}
    />
  ) : (
    <EntryList {...props} onSelect={setSelected} />
  );
}

// Mounted only while open, so every opening starts from fresh values.
// With "entries" (concerts or records) the user first picks which one to edit,
// or adds another.
function CategoryModal({ isOpen, ...props }) {
  if (!isOpen || !FORM_FIELDS[props.category]) {
    return null;
  }

  return props.entries ? (
    <EntryModal {...props} />
  ) : (
    <CategoryModalForm {...props} />
  );
}

export default CategoryModal;
