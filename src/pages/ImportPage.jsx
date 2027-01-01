import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import EveningEditor from "../components/EveningEditor";
import NameField from "../components/NameField";
import MissingWorks from "../components/MissingWorks";
import SameDayChoice from "../components/SameDayChoice";
import {
  getConcertStatus,
  getEveningChanges,
  getSameDayChanges,
  getSameDayEvenings,
  getSavedEvenings,
  isAlreadySaved,
} from "../lib/concerts";
import { CREDIT_FIELDS, CREDIT_NAMES } from "../lib/eveningFields";
import { getImportKind, IMPORT_KINDS } from "../lib/importKinds";
import { getRecords } from "../lib/records";
import { SAME_DAY_ACTIONS } from "../lib/sameDayActions";
import { formatDay, getLanguage, msg, t, tRich } from "../lib/i18n";
import { findItems, readPhotos, saveItems } from "../services/importService";
import { getUserLogs } from "../services/logService";

const PHOTO_LANGUAGES = [
  { code: "eng", language: "en", label: "English" },
  { code: "fra", language: "fr", label: "Français" },
  { code: "ita", language: "it", label: "Italiano" },
  { code: "spa", language: "es", label: "Español" },
  { code: "deu", language: "de", label: "Deutsch" },
];

const BULK_FIELDS = [
  { name: "kind", label: msg("Type") },
  { name: "place", label: msg("Place") },
  ...CREDIT_FIELDS,
  { name: "date", label: msg("Date") },
];

const EMPTY_EVENING = {
  date: "",
  place: "",
  ...Object.fromEntries(CREDIT_NAMES.map((name) => [name, ""])),
  vocals: [],
  works: [],
  unknown: [],
};

const isConcert = (evening) => evening.kind === "concert";

function getWarnings(evening, { isSaved }) {
  const doubtful = evening.works.filter((work) => work.isSure === false).length;

  return [
    isSaved && t("Already in your journal"),
    isConcert(evening) && !evening.date && t("Date missing"),
    evening.isYearGuessed && t("Check the year"),
    evening.isNameGuessed && t("Check place and conductor"),
    evening.dateOptions?.length > 1 && t("Choose the evening"),
    evening.works.length === 0 && t("No work recognised"),
    doubtful > 0 && t("Works to check: {count}", { count: doubtful }),
    evening.unknown.length > 0 &&
      t("Not found in the catalog: {count}", { count: evening.unknown.length }),
  ].filter(Boolean);
}

function canSave(evening) {
  return (
    evening.works.length > 0 && (!isConcert(evening) || Boolean(evening.date))
  );
}

// work id -> formats owned ("Vinyl", "CD") and "alert" for the wishlist.
function getSavedWorks(logs) {
  return new Map(
    logs.map((log) => [
      log.work_id,
      new Set([
        ...getRecords(log).map((record) => record.format),
        ...log.categories.filter((category) => category === "alert"),
      ]),
    ]),
  );
}

// What the journal already has on the day of an evening, and the choice made.
// A choice is forgotten when the date changes: it was about another day.
function getSameDay(evening, savedEvenings, savedWorks) {
  if (!isConcert(evening)) {
    const { format, category } = getImportKind(evening.kind);
    const key = format || category;
    return {
      isSaved:
        evening.works.length > 0 &&
        evening.works.every((work) => savedWorks?.get(work.workId)?.has(key)),
      isAsked: false,
    };
  }

  const options = getSameDayEvenings(evening, savedEvenings || []);
  const isSaved = options.some((saved) => isAlreadySaved(evening, saved));
  const choice =
    evening.choice?.date === evening.date ? evening.choice : undefined;

  return {
    options,
    isSaved,
    isAsked: options.length > 0 && !isSaved,
    action: choice?.action || "",
    target: options.find((saved) => saved.id === choice?.targetId) || options[0],
  };
}

function ImportPage() {
  const { user, journalVersion, notifyJournalChange } = useOutletContext();
  const [searchParams] = useSearchParams();
  // Chosen by the user before anything is read: nothing is guessed.
  const [kind, setKind] = useState(
    () => getImportKind(searchParams.get("kind"))?.value || "",
  );
  const [text, setText] = useState("");
  const [photoLanguage, setPhotoLanguage] = useState(
    () =>
      PHOTO_LANGUAGES.find((item) => item.language === getLanguage())?.code ||
      "eng",
  );
  const [evenings, setEvenings] = useState([]);
  const [checkedIds, setCheckedIds] = useState(() => new Set());
  // null until the journal is loaded.
  const [savedEvenings, setSavedEvenings] = useState(null);
  const [savedWorks, setSavedWorks] = useState(null);
  const [editing, setEditing] = useState(null);
  const [bulkField, setBulkField] = useState("place");
  const [bulkValue, setBulkValue] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const nextId = useRef(1);
  const reviewRef = useRef(null);

  // To recognise concerts that are already in the journal.
  useEffect(() => {
    if (!user?.id) {
      return;
    }

    getUserLogs(user.id)
      .then((logs) => {
        setSavedEvenings(getSavedEvenings(logs));
        setSavedWorks(getSavedWorks(logs));
      })
      .catch((loadError) => setError(loadError.message));
  }, [user?.id, journalVersion]);

  const checked = useMemo(
    () => evenings.filter((evening) => checkedIds.has(evening.id)),
    [evenings, checkedIds],
  );
  const sameDays = useMemo(
    () =>
      new Map(
        evenings.map((evening) => [
          evening.id,
          getSameDay(evening, savedEvenings, savedWorks),
        ]),
      ),
    [evenings, savedEvenings, savedWorks],
  );
  const complete = checked.filter(canSave);
  const asked = complete.filter((evening) => sameDays.get(evening.id).isAsked);
  const waiting = asked.filter((evening) => !sameDays.get(evening.id).action);
  const savable = complete.filter((evening) => !waiting.includes(evening));

  async function run(label, action) {
    setBusy(label);
    setError("");
    setMessage("");

    try {
      await action();
    } catch (actionError) {
      setError(actionError.message || String(actionError));
    } finally {
      setBusy("");
    }
  }

  async function search(source) {
    const found = (
      await findItems(source, {
        isConcert: kind === "concert",
        onCatalogProgress: (progress) =>
          setBusy(
            t("Downloading the catalog, only the first time... {percent}%", {
              percent: Math.round(progress * 100),
            }),
          ),
      })
    ).map((evening) => ({
      ...evening,
      // A list may say which records are CDs and which are vinyl.
      kind:
        (getImportKind(kind).format &&
          IMPORT_KINDS.find(
            (item) =>
              item.format &&
              evening.format?.toLowerCase().includes(item.format.toLowerCase()),
          )?.value) ||
        kind,
      id: `evening-${nextId.current++}`,
    }));

    if (found.length === 0) {
      setError(
        kind === "concert"
          ? msg("No concert found. Check that the text has the dates and the works.")
          : msg("No work found. Check that the text has composers and titles."),
      );
      return;
    }

    setEvenings((previous) => [...previous, ...found]);
    setCheckedIds(
      (previous) =>
        new Set([
          ...previous,
          ...found
            .filter(
              (evening) =>
                canSave(evening) &&
                !getSameDay(evening, savedEvenings, savedWorks).isSaved,
            )
            .map((evening) => evening.id),
        ]),
    );
    setMessage(t("Found: {count}. Check them below.", { count: found.length }));
    requestAnimationFrame(() =>
      reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }

  function handleSearch(event) {
    event.preventDefault();
    run(t("Reading..."), () => search(text));
  }

  function handleFile(event) {
    const [file] = event.target.files;
    event.target.value = "";

    if (file) {
      run(t("Reading..."), async () => {
        const content = await file.text();
        setText(content);
        await search(content);
      });
    }
  }

  function handlePhotos(event) {
    const files = [...event.target.files];
    event.target.value = "";

    if (files.length > 0) {
      run(t("Preparing the photo reader..."), async () => {
        const content = await readPhotos(files, photoLanguage, (progress) =>
          setBusy(
            t("Reading the photo... {percent}%", {
              percent: Math.round(progress * 100),
            }),
          ),
        );
        setText(content);
        await search(content);
      });
    }
  }

  function toggle(id) {
    setCheckedIds((previous) => {
      const next = new Set(previous);

      if (!next.delete(id)) {
        next.add(id);
      }

      return next;
    });
  }

  function replaceEvening(evening) {
    const isNew = !evening.id;
    const saved = isNew
      ? { ...evening, id: `evening-${nextId.current++}` }
      : evening;

    setEvenings((previous) =>
      isNew
        ? [...previous, saved]
        : previous.map((item) => (item.id === saved.id ? saved : item)),
    );
    setCheckedIds((previous) => new Set([...previous, saved.id]));
    setEditing(null);
  }

  function applyBulk(event) {
    event.preventDefault();
    setEvenings((previous) =>
      previous.map((evening) =>
        checkedIds.has(evening.id)
          ? {
              ...evening,
              [bulkField]: bulkValue.trim(),
              ...(bulkField === "date" ? { isYearGuessed: false } : {}),
            }
          : evening,
      ),
    );
    setBulkValue(bulkField === "kind" ? bulkValue : "");
  }

  function choose(ids, choice) {
    setEvenings((previous) =>
      previous.map((evening) =>
        ids.includes(evening.id)
          ? {
              ...evening,
              choice: { ...evening.choice, ...choice, date: evening.date },
            }
          : evening,
      ),
    );
  }

  function getChanges(evening) {
    const { isAsked, target, action } = sameDays.get(evening.id);
    return isAsked
      ? getSameDayChanges(evening, target, action)
      : getEveningChanges(evening);
  }

  function removeChecked() {
    setEvenings((previous) =>
      previous.filter((evening) => !checkedIds.has(evening.id)),
    );
    setCheckedIds(new Set());
  }

  function handleSave() {
    run(t("Saving..."), async () => {
      await saveItems({ userId: user.id, items: savable, getChanges });

      const savedIds = new Set(savable.map((evening) => evening.id));
      const scheduled = savable.filter(
        (evening) =>
          isConcert(evening) && getConcertStatus(evening) === "scheduled",
      ).length;
      const remaining = evenings.filter((evening) => !savedIds.has(evening.id));

      setEvenings(remaining);
      setCheckedIds(new Set(waiting.map((evening) => evening.id)));
      setText("");
      setMessage(
        t("Saved in your journal: {count}. Scheduled: {scheduled}.", {
          count: savable.length,
          scheduled,
        }),
      );
      notifyJournalChange();
    });
  }

  if (!user) {
    return (
      <main className="page">
        <h1>{t("Import")}</h1>
        <p className="text-muted">
          {tRich("<link>Sign in</link> to add concerts to your journal.", {
            link: <Link to="/auth?mode=login" />,
          })}
        </p>
      </main>
    );
  }

  return (
    <main className="page">
      <h1>{t("Import")}</h1>
      <p className="text-muted">
        {t(
          "Add concerts, records or music you are interested in. Everything is read on this device: texts and photos are not sent nor kept.",
        )}
      </p>

      <fieldset className="social-card import-kind">
        <legend>{t("1. What are you adding?")}</legend>
        {IMPORT_KINDS.map(({ value, label }) => (
          <label key={value} className={`chip ${kind === value ? "active" : ""}`}>
            <input
              type="radio"
              name="import-kind"
              checked={kind === value}
              onChange={() => setKind(value)}
            />
            {t(label)}
          </label>
        ))}
        <p className="text-muted">
          {kind
            ? t(getImportKind(kind).help)
            : t("Choose first, so that everything goes to the right place.")}
        </p>
      </fieldset>
      <form className="social-card" onSubmit={handleSearch}>
        <h2>{t("2. Copy and paste")}</h2>
        <p className="text-muted">
          {t(
            "The most precise way: copy the program from a website, an email or a list, with dates, composers and works.",
          )}
        </p>
        <textarea
          className="textarea import-text"
          aria-label={t("Text with the concerts")}
          placeholder={t("Paste the text here")}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!kind || Boolean(busy) || !text.trim()}
        >
          {t("Find concerts")}
        </button>

        <h2 className="import-other">{t("Or choose")}</h2>
        <div className="import-sources">
          <label className={`btn file-btn ${!kind || busy ? "is-disabled" : ""}`}>
            {t("Screenshot or photo")}
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={!kind || Boolean(busy)}
              onChange={handlePhotos}
            />
          </label>
          <label className="import-language">
            <span>{t("Language of the photo")}</span>
            <select
              className="select"
              value={photoLanguage}
              onChange={(event) => setPhotoLanguage(event.target.value)}
            >
              {PHOTO_LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className={`btn file-btn ${!kind || busy ? "is-disabled" : ""}`}>
            {t("File (CSV, text, calendar)")}
            <input
              type="file"
              accept=".csv,.tsv,.txt,.ics,text/plain,text/csv,text/calendar"
              disabled={!kind || Boolean(busy)}
              onChange={handleFile}
            />
          </label>
          <button
            type="button"
            className="btn"
            disabled={!kind || Boolean(busy)}
            onClick={() => setEditing({ ...EMPTY_EVENING, kind })}
          >
            {t("Write it by hand")}
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {busy && <div className="alert">{busy}</div>}
        {message && <div className="alert">{message}</div>}
        {error && <div className="alert error">{t(error)}</div>}
      </div>

      {evenings.length > 0 && (
        <section ref={reviewRef} className="import-review">
          <h2>{t("Check before saving")}</h2>
          <p className="text-muted">
            {t("Nothing is saved until you press the button at the end.")}
          </p>

          <table className="import-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label={t("Select all")}
                    checked={checked.length === evenings.length}
                    onChange={() =>
                      setCheckedIds(
                        checked.length === evenings.length
                          ? new Set()
                          : new Set(evenings.map((evening) => evening.id)),
                      )
                    }
                  />
                  <span className="import-select-all" aria-hidden="true">
                    {t("Select all")}
                  </span>
                </th>
                <th>{t("Date")}</th>
                <th>{t("Place")}</th>
                <th>{t("Performers")}</th>
                <th>{t("Program")}</th>
                <th>{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {evenings.map((evening) => {
                const sameDay = sameDays.get(evening.id);
                const warnings = getWarnings(evening, sameDay);
                return (
                  <tr key={evening.id}>
                    <td className="import-check">
                      <input
                        type="checkbox"
                        aria-label={t("Select {name}", {
                          name: formatDay(evening.date) || evening.place,
                        })}
                        checked={checkedIds.has(evening.id)}
                        onChange={() => toggle(evening.id)}
                      />
                    </td>
                    <td className="import-date">
                      {!isConcert(evening) && (
                        <span className="active-category-pill active-bought">
                          {t(getImportKind(evening.kind).format || "Wishlist")}
                        </span>
                      )}
                      {evening.date
                        ? formatDay(evening.date)
                        : isConcert(evening) && "?"}
                    </td>
                    <td>{evening.place}</td>
                    <td>
                      {[
                        ...CREDIT_NAMES.map((name) => evening[name]),
                        ...evening.vocals.map((line) => line.name),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </td>
                    <td>
                      <ul className="evening-works">
                        {evening.works.map((work) => (
                          <li key={work.workId}>
                            {work.composerName}: {work.title}
                            {work.isSure === false && (
                              <span className="import-warning"> ?</span>
                            )}
                          </li>
                        ))}
                      </ul>
                      {warnings.length > 0 && (
                        <p className="import-warning">{warnings.join(" · ")}</p>
                      )}
                      {sameDay.isAsked && (
                        <SameDayChoice
                          name={evening.id}
                          {...sameDay}
                          onChoose={(choice) => choose([evening.id], choice)}
                        />
                      )}
                    </td>
                    <td className="import-actions">
                      <button
                        type="button"
                        className="btn btn-small"
                        onClick={() => setEditing(evening)}
                      >
                        {t("Edit")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {checked.length > 1 && (
            <form className="import-bulk" onSubmit={applyBulk}>
              <span>
                {t("Change the {count} selected:", {
                  count: checked.length,
                })}
              </span>
              <select
                className="select"
                aria-label={t("What to change")}
                value={bulkField}
                onChange={(event) => {
                  setBulkField(event.target.value);
                  setBulkValue(event.target.value === "kind" ? kind : "");
                }}
              >
                {BULK_FIELDS.map((field) => (
                  <option key={field.name} value={field.name}>
                    {t(field.label)}
                  </option>
                ))}
              </select>
              {bulkField === "kind" ? (
                <select
                  className="select"
                  aria-label={t("New value")}
                  value={bulkValue}
                  onChange={(event) => setBulkValue(event.target.value)}
                >
                  {IMPORT_KINDS.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              ) : bulkField === "date" ? (
                <input
                  className="input"
                  aria-label={t("New value")}
                  required
                  type="date"
                  value={bulkValue}
                  onChange={(event) => setBulkValue(event.target.value)}
                />
              ) : (
                <NameField
                  key={bulkField}
                  field={bulkField}
                  label={t("New value")}
                  required
                  value={bulkValue}
                  onChange={setBulkValue}
                />
              )}
              <button type="submit" className="btn">
                {t("Apply")}
              </button>
            </form>
          )}

          {asked.length > 1 && (
            <div className="import-bulk">
              <span>
                {t("For all {count} selected concerts on a day you already have:", {
                  count: asked.length,
                })}
              </span>
              {SAME_DAY_ACTIONS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className="btn btn-small"
                  onClick={() =>
                    choose(
                      asked.map((evening) => evening.id),
                      { action: value },
                    )
                  }
                >
                  {t(label)}
                </button>
              ))}
            </div>
          )}

          {waiting.length > 0 && (
            <p className="import-warning">
              {t(
                "Choose what to do with the concerts on a day you already have: {count} still to choose. Until then they are not saved.",
                { count: waiting.length },
              )}
            </p>
          )}

          {checked.length > complete.length && (
            <p className="import-warning">
              {t(
                "Selected lines without a work, or concerts without a date, are not saved: {count}.",
                { count: checked.length - complete.length },
              )}
            </p>
          )}

          <MissingWorks items={evenings} />

          <div className="modal-actions">
            <button
              type="button"
              className="btn"
              disabled={Boolean(busy) || checked.length === 0}
              onClick={removeChecked}
            >
              {t("Remove selected from the list")}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={Boolean(busy) || !savedEvenings || savable.length === 0}
              onClick={handleSave}
            >
              {t("Add to my journal: {count}", { count: savable.length })}
            </button>
          </div>
        </section>
      )}

      {editing && (
        <EveningEditor
          evening={editing}
          title={editing.id ? t("Edit") : t("Write it by hand")}
          saveLabel={t("Done")}
          onClose={() => setEditing(null)}
          onSave={replaceEvening}
        />
      )}
    </main>
  );
}

export default ImportPage;
