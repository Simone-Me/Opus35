import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import EveningEditor from "../components/EveningEditor";
import { getConcerts, getConcertStatus, getEveningChanges } from "../lib/concerts";
import { formatDay, getLanguage, msg, t, tRich } from "../lib/i18n";
import { findConcerts, readPhotos } from "../services/importService";
import { applyConcertChanges, getUserLogs } from "../services/logService";

const PHOTO_LANGUAGES = [
  { code: "eng", language: "en", label: "English" },
  { code: "fra", language: "fr", label: "Français" },
  { code: "ita", language: "it", label: "Italiano" },
  { code: "spa", language: "es", label: "Español" },
  { code: "deu", language: "de", label: "Deutsch" },
];

const BULK_FIELDS = [
  { name: "place", label: msg("Place") },
  { name: "orchestra", label: msg("Orchestra") },
  { name: "conductor", label: msg("Conductor") },
  { name: "stageDirector", label: msg("Stage director") },
  { name: "date", label: msg("Date") },
];

const EMPTY_EVENING = {
  date: "",
  place: "",
  orchestra: "",
  conductor: "",
  stageDirector: "",
  vocals: [],
  works: [],
  unknown: [],
};

function getWarnings(evening, savedDays) {
  const doubtful = evening.works.filter((work) => work.isSure === false).length;
  const isSaved =
    evening.works.length > 0 &&
    evening.works.every((work) =>
      savedDays.has(`${work.workId}|${evening.date}`),
    );

  return [
    isSaved && t("Already in your journal"),
    !evening.date && t("Date missing"),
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
  return Boolean(evening.date) && evening.works.length > 0;
}

function ImportPage() {
  const { user, journalVersion, notifyJournalChange } = useOutletContext();
  const [text, setText] = useState("");
  const [photoLanguage, setPhotoLanguage] = useState(
    () =>
      PHOTO_LANGUAGES.find((item) => item.language === getLanguage())?.code ||
      "eng",
  );
  const [evenings, setEvenings] = useState([]);
  const [checkedIds, setCheckedIds] = useState(() => new Set());
  const [savedDays, setSavedDays] = useState(() => new Set());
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
      .then((logs) =>
        setSavedDays(
          new Set(
            logs.flatMap((log) =>
              getConcerts(log).map(
                (concert) => `${log.work_id}|${concert.date}`,
              ),
            ),
          ),
        ),
      )
      .catch((loadError) => setError(loadError.message));
  }, [user?.id, journalVersion]);

  const checked = useMemo(
    () => evenings.filter((evening) => checkedIds.has(evening.id)),
    [evenings, checkedIds],
  );
  const savable = checked.filter(canSave);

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
      await findConcerts(source, (progress) =>
        setBusy(
          t("Downloading the catalog, only the first time... {percent}%", {
            percent: Math.round(progress * 100),
          }),
        ),
      )
    ).map((evening) => ({ ...evening, id: `evening-${nextId.current++}` }));

    if (found.length === 0) {
      setError(
        msg("No concert found. Check that the text has the dates and the works."),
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
                !evening.works.every((work) =>
                  savedDays.has(`${work.workId}|${evening.date}`),
                ),
            )
            .map((evening) => evening.id),
        ]),
    );
    setMessage(t("{count} concerts found. Check them below.", { count: found.length }));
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
    setBulkValue("");
  }

  function removeChecked() {
    setEvenings((previous) =>
      previous.filter((evening) => !checkedIds.has(evening.id)),
    );
    setCheckedIds(new Set());
  }

  function handleSave() {
    run(t("Saving..."), async () => {
      await applyConcertChanges({
        userId: user.id,
        changes: savable.flatMap((evening) => getEveningChanges(evening)),
      });

      const savedIds = new Set(savable.map((evening) => evening.id));
      const scheduled = savable.filter(
        (evening) => getConcertStatus(evening) === "scheduled",
      ).length;
      const remaining = evenings.filter((evening) => !savedIds.has(evening.id));

      setEvenings(remaining);
      setCheckedIds(new Set());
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
        <h1>{t("Import concerts")}</h1>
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
      <h1>{t("Import concerts")}</h1>
      <p className="text-muted">
        {t(
          "Add a whole season or the concerts you have attended. Everything is read on this device: texts and photos are not sent nor kept.",
        )}
      </p>

      <form className="social-card" onSubmit={handleSearch}>
        <h2>{t("Copy and paste")}</h2>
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
          disabled={Boolean(busy) || !text.trim()}
        >
          {t("Find concerts")}
        </button>

        <h2 className="import-other">{t("Or choose")}</h2>
        <div className="import-sources">
          <label className={`btn file-btn ${busy ? "is-disabled" : ""}`}>
            {t("Screenshot or photo")}
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={Boolean(busy)}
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
          <label className={`btn file-btn ${busy ? "is-disabled" : ""}`}>
            {t("File (CSV, text, calendar)")}
            <input
              type="file"
              accept=".csv,.tsv,.txt,.ics,text/plain,text/csv,text/calendar"
              disabled={Boolean(busy)}
              onChange={handleFile}
            />
          </label>
          <button
            type="button"
            className="btn"
            disabled={Boolean(busy)}
            onClick={() => setEditing(EMPTY_EVENING)}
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
                const warnings = getWarnings(evening, savedDays);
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
                      {evening.date ? formatDay(evening.date) : "?"}
                    </td>
                    <td>{evening.place}</td>
                    <td>
                      {[evening.orchestra, evening.conductor]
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
                {t("Change the {count} selected concerts:", {
                  count: checked.length,
                })}
              </span>
              <select
                className="select"
                aria-label={t("What to change")}
                value={bulkField}
                onChange={(event) => {
                  setBulkField(event.target.value);
                  setBulkValue("");
                }}
              >
                {BULK_FIELDS.map((field) => (
                  <option key={field.name} value={field.name}>
                    {t(field.label)}
                  </option>
                ))}
              </select>
              <input
                className="input"
                aria-label={t("New value")}
                maxLength={140}
                required
                type={bulkField === "date" ? "date" : "text"}
                value={bulkValue}
                onChange={(event) => setBulkValue(event.target.value)}
              />
              <button type="submit" className="btn">
                {t("Apply")}
              </button>
            </form>
          )}

          {checked.length > savable.length && (
            <p className="import-warning">
              {t(
                "Selected concerts without a date or a work are not saved: {count}.",
                { count: checked.length - savable.length },
              )}
            </p>
          )}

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
              disabled={Boolean(busy) || savable.length === 0}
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
          title={editing.id ? t("Edit concert") : t("New concert")}
          saveLabel={t("Done")}
          onClose={() => setEditing(null)}
          onSave={replaceEvening}
        />
      )}
    </main>
  );
}

export default ImportPage;
