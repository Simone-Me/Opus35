import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import ConfirmButton from "../components/ConfirmButton";
import { formatDay, msg, t } from "../lib/i18n";
import { fold } from "../lib/importer/normalize";
import { getComposerCatalog } from "../services/catalogService";
import {
  addRequestedWork,
  declineRequest,
  getOpenRequests,
} from "../services/requestService";

const GENRES = [
  msg("Orchestral"),
  msg("Chamber"),
  msg("Keyboard"),
  msg("Vocal"),
  msg("Stage"),
  msg("Ballet"),
  msg("Dance"),
];
const EPOCHS = [
  msg("Medieval"),
  msg("Renaissance"),
  msg("Baroque"),
  msg("Classical"),
  msg("Early Romantic"),
  msg("Romantic"),
  msg("Late Romantic"),
  msg("20th Century"),
  msg("Post-War"),
  msg("21st Century"),
];

function findComposer(catalog, name) {
  const wanted = fold(name).trim();
  return (
    catalog.find((item) => fold(item.complete_name).trim() === wanted) ||
    catalog.find((item) => fold(item.name).trim() === wanted)
  );
}

function RequestCard({ request, catalog, onAnswer }) {
  const [values, setValues] = useState(() => ({
    composer:
      findComposer(catalog, request.composer_name)?.complete_name ||
      request.composer_name,
    title: request.title,
    genre: "",
    year: "",
    role: "composer",
    epoch: "",
    birth: "",
    death: "",
  }));
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const known = findComposer(catalog, values.composer);

  async function answer(action) {
    setIsBusy(true);
    setError("");

    try {
      await action();
      await onAnswer();
    } catch (answerError) {
      setError(answerError.message);
      setIsBusy(false);
    }
  }

  function renderField(name, label, props = {}) {
    return (
      <label className="form-field">
        <span>{label}</span>
        <input
          className="input"
          value={values[name]}
          onChange={(event) =>
            setValues({ ...values, [name]: event.target.value })
          }
          {...props}
        />
      </label>
    );
  }

  function renderSelect(name, label, options, hasEmpty = true) {
    return (
      <label className="form-field">
        <span>{label}</span>
        <select
          className="select"
          value={values[name]}
          onChange={(event) =>
            setValues({ ...values, [name]: event.target.value })
          }
        >
          {hasEmpty && <option value="">{t("Unknown")}</option>}
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {t(text)}
            </option>
          ))}
        </select>
      </label>
    );
  }

  const year = { type: "number", min: 1000, max: 2100 };

  return (
    <form
      className="social-card"
      onSubmit={(event) => {
        event.preventDefault();
        answer(() =>
          addRequestedWork(request.id, { ...values, composer_id: known?.id }),
        );
      }}
    >
      <p className="text-muted">
        {t("Asked on {date}, people: {count}", {
          date: formatDay(request.created_at),
          count: request.user_count,
        })}
      </p>
      <div className="form-grid">
        {renderField("composer", t("Composer or choreographer"), {
          required: true,
          list: "request-composers",
          maxLength: 120,
        })}
        {renderField("title", t("Title"), { required: true, maxLength: 200 })}
        {renderSelect("genre", t("Genre"), GENRES.map((genre) => [genre, genre]))}
        {renderField("year", t("Year"), year)}
      </div>
      {known ? (
        <p className="text-muted">{t("Already in the catalog: only the work is added.")}</p>
      ) : (
        <>
          <p className="import-warning">{t("New name: it is added to the catalog too.")}</p>
          <div className="form-grid">
            {renderSelect(
              "role",
              t("Role"),
              [
                ["composer", msg("Composer")],
                ["choreographer", msg("Choreographer")],
              ],
              false,
            )}
            {renderSelect("epoch", t("Epoch"), EPOCHS.map((epoch) => [epoch, epoch]))}
            {renderField("birth", t("Born in"), year)}
            {renderField("death", t("Died in"), year)}
          </div>
        </>
      )}
      {error && <div className="alert error">{t(error)}</div>}
      <div className="modal-actions">
        <ConfirmButton
          disabled={isBusy}
          onConfirm={() => answer(() => declineRequest(request.id))}
        >
          {t("Decline")}
        </ConfirmButton>
        <button type="submit" className="btn btn-primary" disabled={isBusy}>
          {t("Add to the catalog")}
        </button>
      </div>
    </form>
  );
}

// Only for the creator of the app. The database refuses everybody else.
function RequestsPage() {
  const { user, refreshCatalog } = useOutletContext();
  const [requests, setRequests] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [error, setError] = useState("");
  const userId = user?.id;

  const load = useCallback(
    () =>
      Promise.all([getComposerCatalog({ isFresh: true }), getOpenRequests()])
        .then(([composers, open]) => {
          setCatalog(composers);
          setRequests(open);
        })
        .catch((loadError) => setError(loadError.message)),
    [],
  );

  useEffect(() => {
    if (userId) {
      load();
    }
  }, [userId, load]);

  return (
    <main className="page">
      <h1>{t("Catalog requests")}</h1>
      {error && <div className="alert error">{t(error)}</div>}
      {!user && <p className="text-muted">{t("Sign in first.")}</p>}
      {requests?.length === 0 && (
        <p className="text-muted">{t("No requests waiting.")}</p>
      )}
      <datalist id="request-composers">
        {catalog.map((composer) => (
          <option key={composer.id} value={composer.complete_name || composer.name} />
        ))}
      </datalist>
      {(requests || []).map((request) => (
        <RequestCard
          key={request.id}
          request={request}
          catalog={catalog}
          onAnswer={() => Promise.all([load(), refreshCatalog()])}
        />
      ))}
    </main>
  );
}

export default RequestsPage;
