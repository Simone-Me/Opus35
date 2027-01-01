import { useEffect, useMemo, useState } from "react";
import { t } from "../lib/i18n";
import { fold } from "../lib/importer/normalize";
import MissingWorkForm from "./MissingWorkForm";
import { getFullWorksIndex } from "../services/catalogService";

const MAX_RESULTS = 8;

// Search among all works, by any words of composer and title.
function WorkPicker({ initialQuery = "", excludedIds, onPick }) {
  const [query, setQuery] = useState(initialQuery);
  const [works, setWorks] = useState(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let isCurrent = true;

    getFullWorksIndex((value) => isCurrent && setProgress(value))
      .then((index) => isCurrent && setWorks(index))
      .catch((loadError) => isCurrent && setError(loadError.message));

    return () => {
      isCurrent = false;
    };
  }, []);

  const searchable = useMemo(
    () =>
      (works || []).map((work) => ({
        work,
        text: fold(
          `${work.composer.complete_name || ""} ${work.composer.name} ${work.title}`,
        ),
      })),
    [works],
  );

  const results = useMemo(() => {
    const words = fold(query).split(/[^a-z0-9]+/).filter(Boolean);

    if (words.join("").length < 3) {
      return [];
    }

    return searchable
      .filter(({ text }) => words.every((word) => text.includes(word)))
      .sort(
        (left, right) =>
          (right.work.popularity || 0) - (left.work.popularity || 0) ||
          left.work.title.length - right.work.title.length,
      )
      .slice(0, MAX_RESULTS)
      .map(({ work }) => work);
  }, [searchable, query]);

  return (
    <div className="user-search">
      <input
        className="input"
        type="search"
        autoComplete="off"
        aria-label={t("Search composer and title")}
        placeholder={t("Search composer and title")}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
          }
        }}
      />
      {error && <div className="alert error">{t(error)}</div>}
      {!works && !error && (
        <p className="text-muted">
          {t("Loading the catalog... {percent}%", {
            percent: Math.round(progress * 100),
          })}
        </p>
      )}
      {works && query.trim().length >= 3 && results.length === 0 && (
        <MissingWorkForm title={query.trim()} />
      )}
      {results.length > 0 && (
        <ul className="user-list">
          {results.map((work) => (
            <li className="user-row" key={work.id}>
              <span>
                {work.title}
                <span className="text-muted"> · {work.composer.name}</span>
              </span>
              <button
                type="button"
                className="btn btn-small"
                disabled={excludedIds.has(work.id)}
                onClick={() => onPick(work)}
              >
                {excludedIds.has(work.id) ? t("Added") : t("Add")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default WorkPicker;
