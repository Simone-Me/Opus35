import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import IconStreamlineUltimateInformationCircleBold from "~icons/streamline-ultimate/information-circle-bold";
import CatalogDownload from "../components/CatalogDownload";
import {
  getComposerCatalog,
  getDownloadedComposerIds,
  getLocalWorksIndex,
} from "../services/catalogService";
import {
  generateDailyRecommendation,
  getDailyRecommendation,
} from "../services/recommendationService";
import { t } from "../lib/i18n";

const SORTABLE_COLUMNS = {
  title: "title",
  composer: "composer",
  epoch: "epoch",
  genre: "genre",
  year: "publication_year",
};

function normalizeValue(value) {
  return (value || "").toString().toLowerCase();
}

function ZibaldonePage() {
  const { user } = useOutletContext();
  const [works, setWorks] = useState([]);
  const [downloadedCount, setDownloadedCount] = useState(0);
  const [composerCount, setComposerCount] = useState(0);
  const [query, setQuery] = useState("");
  const [epochFilter, setEpochFilter] = useState("all");
  const [genreFilter, setGenreFilter] = useState("all");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState(SORTABLE_COLUMNS.title);
  const [sortDirection, setSortDirection] = useState("asc");
  const [isLoading, setIsLoading] = useState(true);
  const [isRecommendationLoading, setIsRecommendationLoading] = useState(false);
  const [isGeneratingRecommendation, setIsGeneratingRecommendation] =
    useState(false);
  const [dailyRecommendation, setDailyRecommendation] = useState(null);
  const [error, setError] = useState("");

  const loadLocalWorks = useCallback(async () => {
    setWorks(await getLocalWorksIndex());
    setDownloadedCount((await getDownloadedComposerIds()).length);
  }, []);

  useEffect(() => {
    async function loadIndex() {
      try {
        setIsLoading(true);
        setError("");
        await loadLocalWorks();
        setComposerCount((await getComposerCatalog()).length);
      } catch (loadError) {
        setError(loadError.message);
      } finally {
        setIsLoading(false);
      }
    }

    loadIndex();
  }, [loadLocalWorks]);

  useEffect(() => {
    async function loadDailyRecommendation() {
      if (!user?.id) {
        setDailyRecommendation(null);
        return;
      }

      setIsRecommendationLoading(true);

      try {
        const recommendation = await getDailyRecommendation({
          userId: user.id,
        });
        setDailyRecommendation(recommendation);
      } catch (recommendationError) {
        setError(recommendationError.message);
      } finally {
        setIsRecommendationLoading(false);
      }
    }

    loadDailyRecommendation();
  }, [user?.id]);

  useEffect(() => {
    setPage(1);
  }, [query, epochFilter, genreFilter, pageSize, sortBy, sortDirection]);

  async function handleGenerateRecommendation() {
    if (!user?.id) {
      setError(t("Sign in to generate your daily recommendation."));
      return;
    }

    setError("");
    setIsGeneratingRecommendation(true);

    try {
      const { recommendation } = await generateDailyRecommendation({
        userId: user.id,
      });

      setDailyRecommendation(recommendation);
    } catch (generationError) {
      setError(generationError.message);
    } finally {
      setIsGeneratingRecommendation(false);
    }
  }

  const availableEpochs = useMemo(() => {
    const values = new Set();

    works.forEach((work) => {
      if (work.composer?.epoch) {
        values.add(work.composer.epoch);
      }
    });

    return Array.from(values).sort((left, right) => left.localeCompare(right));
  }, [works]);

  const availableGenres = useMemo(() => {
    const values = new Set();

    works.forEach((work) => {
      if (work.genre) {
        values.add(work.genre);
      }
    });

    return Array.from(values).sort((left, right) => left.localeCompare(right));
  }, [works]);

  const filteredWorks = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const filtered = works.filter((work) => {
      const matchesQuery =
        !normalizedQuery ||
        normalizeValue(work.title).includes(normalizedQuery) ||
        normalizeValue(work.composer?.name).includes(normalizedQuery);

      const matchesEpoch =
        epochFilter === "all" || work.composer?.epoch === epochFilter;
      const matchesGenre = genreFilter === "all" || work.genre === genreFilter;

      return matchesQuery && matchesEpoch && matchesGenre;
    });

    const sorted = [...filtered].sort((left, right) => {
      // Works without a date always go last, in both directions.
      if (sortBy === SORTABLE_COLUMNS.year) {
        if (!left.publication_year || !right.publication_year) {
          return (
            Number(!left.publication_year) - Number(!right.publication_year)
          );
        }

        return sortDirection === "asc"
          ? left.publication_year - right.publication_year
          : right.publication_year - left.publication_year;
      }

      const leftValue =
        sortBy === SORTABLE_COLUMNS.composer
          ? normalizeValue(left.composer?.name)
          : sortBy === SORTABLE_COLUMNS.epoch
            ? normalizeValue(left.composer?.epoch)
            : normalizeValue(left[sortBy]);

      const rightValue =
        sortBy === SORTABLE_COLUMNS.composer
          ? normalizeValue(right.composer?.name)
          : sortBy === SORTABLE_COLUMNS.epoch
            ? normalizeValue(right.composer?.epoch)
            : normalizeValue(right[sortBy]);

      if (leftValue < rightValue) {
        return sortDirection === "asc" ? -1 : 1;
      }

      if (leftValue > rightValue) {
        return sortDirection === "asc" ? 1 : -1;
      }

      return 0;
    });

    return sorted;
  }, [works, query, epochFilter, genreFilter, sortBy, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(filteredWorks.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const pagedWorks = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredWorks.slice(start, start + pageSize);
  }, [filteredWorks, currentPage, pageSize]);

  function toggleSort(columnKey) {
    if (sortBy === columnKey) {
      setSortDirection((previous) => (previous === "asc" ? "desc" : "asc"));
      return;
    }

    setSortBy(columnKey);
    setSortDirection("asc");
  }

  function sortLabel(columnKey, label) {
    if (sortBy !== columnKey) {
      return label;
    }

    return `${label} ${sortDirection === "asc" ? "↑" : "↓"}`;
  }

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>{t("Zibaldone")}</h1>
          <p className="text-muted">{t("Flat index of the works saved on this device.")}</p>
        </div>

        <div className="recommendation-actions">
          <button
            className="btn"
            type="button"
            onClick={handleGenerateRecommendation}
            disabled={isGeneratingRecommendation}
          >
            {isGeneratingRecommendation
              ? t("Generating...")
              : t("Random recommendation")}
          </button>
          <span
            className="recommendation-info-icon"
            title={t("It can be generated only once per day. The same recommendation is shown until 23:59.")}
            aria-label={t("Daily recommendation info")}
          >
            <IconStreamlineUltimateInformationCircleBold
              aria-hidden="true"
              height="18"
              width="18"
            />
          </span>
        </div>
      </div>

      {isRecommendationLoading ? (
        <p className="text-muted">{t("Loading your daily recommendation...")}</p>
      ) : dailyRecommendation?.work ? (
        <section className="daily-recommendation-card">
          <h2>{t("Today's recommendation")}</h2>
          <p>
            <strong>{dailyRecommendation.work.title}</strong>
            {" · "}
            {dailyRecommendation.work.composer?.complete_name ||
              dailyRecommendation.work.composer?.name ||
              t("Unknown composer")}
          </p>
          <p className="text-muted">
            {t("Date: {date}", {
              date: dailyRecommendation.work.publication_year || t("TBD"),
            })}
          </p>
        </section>
      ) : (
        <p className="text-muted">{t("No recommendation generated today yet.")}</p>
      )}

      <CatalogDownload
        downloadedCount={downloadedCount}
        totalCount={composerCount}
        onChange={loadLocalWorks}
      />

      <div className="zibaldone-toolbar">
        <input
          className="input"
          type="search"
          placeholder={t("Search by opus title or composer")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        <select
          className="select"
          value={epochFilter}
          onChange={(event) => setEpochFilter(event.target.value)}
        >
          <option value="all">{t("All epochs")}</option>
          {availableEpochs.map((epoch) => (
            <option key={epoch} value={epoch}>
              {t(epoch)}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={genreFilter}
          onChange={(event) => setGenreFilter(event.target.value)}
        >
          <option value="all">{t("All genres")}</option>
          {availableGenres.map((genre) => (
            <option key={genre} value={genre}>
              {t(genre)}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={pageSize}
          onChange={(event) => setPageSize(Number(event.target.value))}
        >
          <option value={10}>{t("{count} / page", { count: 10 })}</option>
          <option value={25}>{t("{count} / page", { count: 25 })}</option>
          <option value={50}>{t("{count} / page", { count: 50 })}</option>
          <option value={100}>{t("{count} / page", { count: 100 })}</option>
        </select>
      </div>

      {error && <div className="alert error">{t(error)}</div>}

      {isLoading ? (
        <div className="table-skeleton">
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
        </div>
      ) : (
        <>
          <p className="text-muted">{t("{count} works found.", { count: filteredWorks.length })}</p>
          <table className="table">
            <thead>
              <tr>
                <th>
                  <button
                    className="table-sort-btn"
                    onClick={() => toggleSort(SORTABLE_COLUMNS.title)}
                  >
                    {sortLabel(SORTABLE_COLUMNS.title, t("Opus"))}
                  </button>
                </th>
                <th>
                  <button
                    className="table-sort-btn"
                    onClick={() => toggleSort(SORTABLE_COLUMNS.composer)}
                  >
                    {sortLabel(SORTABLE_COLUMNS.composer, t("Composer"))}
                  </button>
                </th>
                <th>
                  <button
                    className="table-sort-btn"
                    onClick={() => toggleSort(SORTABLE_COLUMNS.epoch)}
                  >
                    {sortLabel(SORTABLE_COLUMNS.epoch, t("Epoch"))}
                  </button>
                </th>
                <th>
                  <button
                    className="table-sort-btn"
                    onClick={() => toggleSort(SORTABLE_COLUMNS.genre)}
                  >
                    {sortLabel(SORTABLE_COLUMNS.genre, t("Genre"))}
                  </button>
                </th>
                <th>
                  <button
                    className="table-sort-btn"
                    onClick={() => toggleSort(SORTABLE_COLUMNS.year)}
                  >
                    {sortLabel(SORTABLE_COLUMNS.year, t("Date"))}
                  </button>
                </th>
                <th>{t("Composer page")}</th>
              </tr>
            </thead>
            <tbody>
              {pagedWorks.map((work) => (
                <tr key={work.id}>
                  <td>{work.title}</td>
                  <td>{work.composer?.name || t("Unknown composer")}</td>
                  <td>{t(work.composer?.epoch || "Unknown")}</td>
                  <td>{t(work.genre || "Unknown")}</td>
                  <td>{work.publication_year || t("TBD")}</td>
                  <td>
                    {work.composer?.id ? (
                      <Link
                        className="btn btn-small"
                        to={`/composer/${work.composer.id}`}
                      >{t("Open")}</Link>
                    ) : (
                      <span className="text-muted">{t("n/a")}</span>
                    )}
                  </td>
                </tr>
              ))}

              {pagedWorks.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-muted">
                    {works.length === 0
                      ? t("No works on this device yet. Download everything above, or only the composers you like from the Composers page.")
                      : t("No works match the current filters.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="pagination-row">
            <button
              className="btn btn-small"
              disabled={currentPage <= 1}
              onClick={() => setPage((previous) => Math.max(1, previous - 1))}
            >{t("Prev")}</button>
            <span className="text-muted">
              {t("Page {page} / {total}", { page: currentPage, total: totalPages })}
            </span>
            <button
              className="btn btn-small"
              disabled={currentPage >= totalPages}
              onClick={() =>
                setPage((previous) => Math.min(totalPages, previous + 1))
              }
            >{t("Next")}</button>
          </div>
        </>
      )}
    </main>
  );
}

export default ZibaldonePage;
