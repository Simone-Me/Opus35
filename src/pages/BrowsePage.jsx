import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import CatalogDownload from "../components/CatalogDownload";
import MissingWorkForm from "../components/MissingWorkForm";
import Pager from "../components/Pager";
import { t } from "../lib/i18n";
import { fold } from "../lib/importer/normalize";
import {
  getComposerCatalog,
  getDownloadedComposerIds,
} from "../services/catalogService";

const PAGE_SIZE = 24;
const CHOREOGRAPHERS = "choreographers";

// "(LA)HORDE" is under L, "Čiurlionis" under C.
function getLetter(composer) {
  return (fold(composer.name).match(/[a-z]/)?.[0] || "#").toUpperCase();
}

function LoadingCatalog() {
  return (
    <div className="composer-grid">
      {Array.from({ length: 6 }).map((_, index) => (
        <article className="composer-card" key={index}>
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-line" />
        </article>
      ))}
    </div>
  );
}

function BrowsePage() {
  const [catalog, setCatalog] = useState([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [letter, setLetter] = useState("");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadedIds, setDownloadedIds] = useState(() => new Set());
  // Composers ticked to download, or null when not choosing.
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    getComposerCatalog()
      .then(setCatalog)
      .catch((loadError) => setError(loadError.message))
      .finally(() => setIsLoading(false));
  }, []);

  const refreshDownloaded = useCallback(async () => {
    setDownloadedIds(new Set(await getDownloadedComposerIds()));
  }, []);

  useEffect(() => {
    getDownloadedComposerIds()
      .then((ids) => setDownloadedIds(new Set(ids)))
      .catch((readError) => setError(readError.message));
  }, []);

  const epochs = useMemo(
    () =>
      [...new Set(catalog.map(({ epoch }) => epoch).filter(Boolean))].sort(
        (left, right) => left.localeCompare(right),
      ),
    [catalog],
  );

  // By surname, accents aside. The letters are those of this list.
  const matching = useMemo(() => {
    const text = fold(query).trim();
    return catalog
      .filter((composer) => {
        const inGroup =
          !group ||
          (group === CHOREOGRAPHERS
            ? composer.role === "choreographer"
            : composer.epoch === group);
        return (
          inGroup &&
          fold(`${composer.name} ${composer.complete_name || ""}`).includes(text)
        );
      })
      .sort((left, right) =>
        fold(left.name)
          .replace(/^[^a-z]+/, "")
          .localeCompare(fold(right.name).replace(/^[^a-z]+/, "")),
      );
  }, [catalog, query, group]);
  const letters = [...new Set(matching.map(getLetter))];
  const activeLetter = letters.includes(letter) ? letter : "";
  const found = activeLetter
    ? matching.filter((composer) => getLetter(composer) === activeLetter)
    : matching;
  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);

  function toggleSelected(composerId) {
    const next = new Set(selected);

    if (!next.delete(composerId)) {
      next.add(composerId);
    }

    setSelected(next);
  }

  function changePage(next) {
    setPage(next);
    window.scrollTo({ top: 0 });
  }

  return (
    <main className="page">
      <h1>{t("Composers")}</h1>

      <div className="browse-toolbar">
        <input
          className="input"
          type="search"
          aria-label={t("Search composer")}
          placeholder={t("Search composer")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setLetter("");
            setPage(1);
          }}
        />
        <select
          className="select"
          aria-label={t("Epoch")}
          value={group}
          onChange={(event) => {
            setGroup(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("All epochs")}</option>
          {epochs.map((epoch) => (
            <option key={epoch} value={epoch}>
              {t(epoch)}
            </option>
          ))}
          <option value={CHOREOGRAPHERS}>{t("Choreographers")}</option>
        </select>
      </div>

      {error && <div className="alert error">{t(error)}</div>}

      <nav className="letter-row" aria-label={t("First letter")}>
        {letters.map((item) => (
          <button
            key={item}
            type="button"
            className={`letter-btn ${item === activeLetter ? "active" : ""}`}
            aria-pressed={item === activeLetter}
            onClick={() => {
              setLetter(item === activeLetter ? "" : item);
              setPage(1);
            }}
          >
            {item}
          </button>
        ))}
      </nav>

      <div className={`browse-summary ${selected ? "is-selecting" : ""}`}>
        {!selected && (
          <p className="text-muted">
            {t("{count} composers found.", { count: found.length })}
          </p>
        )}
        <CatalogDownload
          downloadedCount={downloadedIds.size}
          totalCount={catalog.length}
          onChange={refreshDownloaded}
          selected={selected}
          onSelect={setSelected}
        />
      </div>

      {isLoading ? (
        <LoadingCatalog />
      ) : (
        <>
          <section className="composer-grid">
            {found
              .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
              .map((composer) => {
                const isDownloaded = downloadedIds.has(composer.id);
                const content = (
                  <>
                    <span className="composer-title">{composer.name}</span>
                    <span className="composer-meta">
                      {t(
                        composer.role === "choreographer"
                          ? "Choreographer"
                          : composer.epoch || "Unknown period",
                      )}
                      {isDownloaded && ` · ${t("on this device")}`}
                    </span>
                  </>
                );

                return selected ? (
                  <label className="composer-card composer-link" key={composer.id}>
                    <input
                      type="checkbox"
                      checked={isDownloaded || selected.has(composer.id)}
                      disabled={isDownloaded}
                      onChange={() => toggleSelected(composer.id)}
                    />
                    <span className="composer-card-main">{content}</span>
                  </label>
                ) : (
                  <Link
                    className="composer-card composer-link"
                    key={composer.id}
                    to={`/composer/${composer.id}`}
                  >
                    <span className="composer-card-main">{content}</span>
                  </Link>
                );
              })}
          </section>
          <Pager
            page={currentPage}
            pageCount={pageCount}
            onChange={changePage}
          />

          {found.length === 0 && !error && (
            <div className="empty-state-card">
              <p className="text-muted">
                {t("No composers match the current filters.")}
              </p>
              <MissingWorkForm key={query} composer={query.trim()} />
            </div>
          )}
        </>
      )}
    </main>
  );
}

export default BrowsePage;
