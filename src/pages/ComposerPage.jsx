import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import IconStreamlineUltimateBinocular from "~icons/streamline-ultimate/binocular";
import IconStreamlineUltimateCdPlaying from "~icons/streamline-ultimate/cd-playing";
import IconStreamlineUltimateMusicOnOff1 from "~icons/streamline-ultimate/music-on-off-1";
import IconStreamlineUltimateSafetyDrownHand from "~icons/streamline-ultimate/safety-drown-hand";
import IconStreamlineUltimateSmileySmile1Bold from "~icons/streamline-ultimate/smiley-smile-1-bold";
import CategoryModal from "../components/CategoryModal";
import { getConcerts, getConcertStatus } from "../lib/concerts";
import {
  CATEGORIES,
  CATEGORY_ORDER,
  DETAILED_CATEGORIES,
} from "../lib/categories";
import { hasSupabaseCredentials } from "../lib/supabaseClient";
import {
  enrichComposerFromWikipedia,
  getComposerWithWorks,
  refreshComposer,
} from "../services/catalogService";
import {
  deleteComposerNote,
  getComposerNote,
  upsertComposerNote,
} from "../services/composerNoteService";
import {
  getUserLogs,
  removeConcert,
  removeUserLogCategory,
  toggleUserLogCategory,
} from "../services/logService";
import { saveCategoryWithInvites } from "../services/socialService";
import { formatDay, msg, t, tRich } from "../lib/i18n";

const COMPOSER_NOTE_MAX_LENGTH = 500;
const WORK_ACTION_FILTERS = ["heard", "favorite", "bought", "alert"];

const WORK_ACTION_METADATA = {
  heard: {
    icon: IconStreamlineUltimateBinocular,
    actionLabel: msg("attended"),
    filterLabel: msg("Attended"),
    hint: msg("attended a performance of the opus"),
  },
  bought: {
    icon: IconStreamlineUltimateCdPlaying,
    actionLabel: msg("own"),
    filterLabel: msg("Record"),
    hint: msg("bought a recording of the opus"),
  },
  favorite: {
    icon: IconStreamlineUltimateSmileySmile1Bold,
    actionLabel: msg("favorite"),
    filterLabel: msg("Favorite"),
    hint: msg("marked as a favorite"),
  },
  alert: {
    icon: IconStreamlineUltimateSafetyDrownHand,
    actionLabel: msg("alert"),
    filterLabel: msg("Alert"),
    hint: msg("interested to go to a performance or buy a record"),
  },
};

function isOnlyScheduled(log) {
  const concerts = getConcerts(log);
  return (
    concerts.length > 0 &&
    concerts.every((concert) => getConcertStatus(concert) !== "attended")
  );
}

// Concerts still to come have their own label next to the attended ones.
function getCategoryPills(log) {
  return (log?.categories || []).flatMap((category) => {
    if (category !== "heard") {
      return [{ category, label: CATEGORIES[category]?.label || category }];
    }

    const concerts = getConcerts(log);
    const attended = concerts.filter(
      (concert) => getConcertStatus(concert) === "attended",
    ).length;

    return [
      { category, label: CATEGORIES.heard.label, count: attended },
      {
        category: "scheduled",
        label: msg("Scheduled"),
        count: concerts.length - attended,
      },
    ].filter((pill) => pill.count > 0);
  });
}

function getShortBio(value) {
  return (value || "").trim();
}

function ComposerPage() {
  const { composerId } = useParams();
  const { user, social, journalVersion, refreshEvenings } =
    useOutletContext();

  const [composer, setComposer] = useState(null);
  const [works, setWorks] = useState([]);
  const [savedAt, setSavedAt] = useState(null);
  const [logs, setLogs] = useState([]);

  const [query, setQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState("all");
  const [actionFilters, setActionFilters] = useState([]);
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const [expandedWorkId, setExpandedWorkId] = useState(null);
  const [activeTab, setActiveTab] = useState("works");
  const [composerNote, setComposerNote] = useState(null);
  const [composerNoteDraft, setComposerNoteDraft] = useState("");
  const [isComposerNoteLoading, setIsComposerNoteLoading] = useState(false);
  const [isComposerNoteSaving, setIsComposerNoteSaving] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isWorksLoading, setIsWorksLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);
  const [hasTriedEnrichment, setHasTriedEnrichment] = useState(false);
  const [enrichmentNotice, setEnrichmentNotice] = useState("");
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const [canExpandBio, setCanExpandBio] = useState(false);

  const [error, setError] = useState("");
  const bioRef = useRef(null);

  const [modalState, setModalState] = useState({
    isOpen: false,
    category: null,
    workId: null,
    workTitle: "",
    initialValues: {},
  });

  useEffect(() => {
    async function loadComposerPageData() {
      if (!hasSupabaseCredentials) {
        setIsLoading(false);
        setIsWorksLoading(false);
        return;
      }

      setIsLoading(true);
      setIsWorksLoading(true);
      setError("");
      setEnrichmentNotice("");

      try {
        const data = await getComposerWithWorks(composerId);
        setComposer(data.composer);
        setWorks(data.works);
        setSavedAt(data.savedAt);
      } catch (loadError) {
        setComposer(null);
        setError(loadError.message);
      } finally {
        setIsLoading(false);
        setIsWorksLoading(false);
      }
    }

    setHasTriedEnrichment(false);
    loadComposerPageData();
  }, [composerId]);

  useEffect(() => {
    async function loadLogs() {
      if (!user?.id) {
        setLogs([]);
        return;
      }

      try {
        const data = await getUserLogs(user.id);
        setLogs(data);
      } catch (loadError) {
        setError(loadError.message);
      }
    }

    loadLogs();
  }, [user?.id, journalVersion]);

  useEffect(() => {
    async function loadComposerNote() {
      if (!user?.id || !composer?.id) {
        setComposerNote(null);
        setComposerNoteDraft("");
        return;
      }

      setIsComposerNoteLoading(true);

      try {
        const note = await getComposerNote({
          userId: user.id,
          composerId: composer.id,
        });
        setComposerNote(note);
        setComposerNoteDraft(note?.note || "");
      } catch (noteError) {
        setError(noteError.message);
      } finally {
        setIsComposerNoteLoading(false);
      }
    }

    loadComposerNote();
  }, [user?.id, composer?.id]);

  useEffect(() => {
    async function enrichComposer() {
      if (
        !composer ||
        composer.bio ||
        hasTriedEnrichment ||
        !hasSupabaseCredentials
      ) {
        return;
      }

      setHasTriedEnrichment(true);
      setIsEnriching(true);

      try {
        await enrichComposerFromWikipedia(composer.id);
        const freshComposer = await refreshComposer(composer.id);
        setComposer(freshComposer || composer);
      } catch (enrichError) {
        console.warn("Biography enrichment unavailable", enrichError);
        setEnrichmentNotice(
          t("Biography enrichment is temporarily unavailable. You can continue browsing works."),
        );
      } finally {
        setIsEnriching(false);
      }
    }

    enrichComposer();
  }, [composer, hasTriedEnrichment]);

  useEffect(() => {
    setPage(1);
  }, [query, genreFilter, actionFilters, pageSize]);

  useEffect(() => {
    setExpandedWorkId(null);
  }, [composerId]);

  useEffect(() => {
    setActiveTab("works");
  }, [composerId]);

  useEffect(() => {
    setIsBioExpanded(false);
  }, [composer?.id, composer?.bio]);

  useEffect(() => {
    if (isBioExpanded) {
      return;
    }

    const element = bioRef.current;

    if (!element || !composer?.bio) {
      setCanExpandBio(false);
      return;
    }

    // Delay measurement so layout and line-clamp styles are fully applied.
    const frame = requestAnimationFrame(() => {
      const hasOverflow = element.scrollHeight > element.clientHeight + 1;
      setCanExpandBio(hasOverflow);
    });

    return () => cancelAnimationFrame(frame);
  }, [composer?.bio, isBioExpanded]);

  const workLogLookup = useMemo(() => {
    const map = new Map();

    logs.forEach((log) => {
      map.set(log.work_id, log);
    });

    return map;
  }, [logs]);

  const placeOptions = useMemo(() => {
    const values = new Set(["Philharmonie de Paris", "Opera de Paris"]);

    logs.forEach((log) => {
      const recordPlace = log?.details?.bought?.place;

      getConcerts(log).forEach((concert) => {
        if (concert.place) {
          values.add(concert.place);
        }
      });

      if (recordPlace) {
        values.add(recordPlace);
      }
    });

    return Array.from(values).sort((left, right) => left.localeCompare(right));
  }, [logs]);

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

    return works.filter((work) => {
      const matchesQuery =
        !normalizedQuery ||
        (work.title || "").toLowerCase().includes(normalizedQuery);
      const matchesGenre = genreFilter === "all" || work.genre === genreFilter;
      const activeCategories = workLogLookup.get(work.id)?.categories || [];
      const matchesActionFilter =
        actionFilters.length === 0 ||
        actionFilters.some((category) => activeCategories.includes(category));

      return matchesQuery && matchesGenre && matchesActionFilter;
    });
  }, [works, query, genreFilter, workLogLookup, actionFilters]);

  const totalPages = Math.max(1, Math.ceil(filteredWorks.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const pagedWorks = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredWorks.slice(start, start + pageSize);
  }, [filteredWorks, currentPage, pageSize]);

  async function refreshLogs() {
    if (!user?.id) {
      setLogs([]);
      return;
    }

    const data = await getUserLogs(user.id);
    setLogs(data);
  }

  async function handleUpdateWorks() {
    setIsWorksLoading(true);
    setError("");

    try {
      const data = await getComposerWithWorks(composerId, { force: true });
      setComposer(data.composer);
      setWorks(data.works);
      setSavedAt(data.savedAt);
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      setIsWorksLoading(false);
    }
  }

  function handleActionFilterToggle(category) {
    setActionFilters((previous) => {
      if (previous.includes(category)) {
        return previous.filter((value) => value !== category);
      }

      return [...previous, category];
    });
  }

  async function handleCategoryAction(workId, workTitle, category) {
    if (!user?.id) {
      setError(t("Sign in first to save categories."));
      return;
    }

    if (DETAILED_CATEGORIES.includes(category)) {
      const existingLog = workLogLookup.get(workId);
      const existingDetails = existingLog?.details?.[category] || {};

      setModalState({
        isOpen: true,
        category,
        workId,
        workTitle,
        initialValues: existingDetails,
      });
      return;
    }

    try {
      await toggleUserLogCategory({ userId: user.id, workId, category });
      await refreshLogs();
    } catch (actionError) {
      setError(actionError.message);
    }
  }

  async function handleModalSave(values, invitees) {
    if (!user?.id || !modalState.workId || !modalState.category) {
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const inviteError = await saveCategoryWithInvites({
        userId: user.id,
        workId: modalState.workId,
        category: modalState.category,
        details: values,
        invitees,
      });
      setModalState({
        isOpen: false,
        category: null,
        workId: null,
        workTitle: "",
        initialValues: {},
      });
      setError(inviteError);
      await Promise.all([
        refreshLogs(),
        social.refresh(),
        refreshEvenings(),
      ]);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleModalRemove(concert) {
    if (!user?.id || !modalState.workId || !modalState.category) {
      return;
    }

    setIsSaving(true);

    try {
      if (modalState.category === "heard") {
        await removeConcert({
          userId: user.id,
          workId: modalState.workId,
          concertId: concert.id,
        });
      } else {
        await removeUserLogCategory({
          userId: user.id,
          workId: modalState.workId,
          category: modalState.category,
        });
      }
      setModalState({
        isOpen: false,
        category: null,
        workId: null,
        workTitle: "",
        initialValues: {},
      });
      await refreshLogs();
    } catch (removeError) {
      setError(removeError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveComposerNote(event) {
    event.preventDefault();

    if (!user?.id || !composer?.id) {
      setError(t("Sign in first to save a composer note."));
      return;
    }

    const normalizedNote = composerNoteDraft.trim();

    if (!normalizedNote) {
      setError(t("Write a note before saving."));
      return;
    }

    if (normalizedNote.length > COMPOSER_NOTE_MAX_LENGTH) {
      setError(t("Note must be 500 characters or fewer."));
      return;
    }

    setError("");
    setIsComposerNoteSaving(true);

    try {
      const savedNote = await upsertComposerNote({
        userId: user.id,
        composerId: composer.id,
        note: normalizedNote,
      });

      setComposerNote(savedNote);
      setComposerNoteDraft(savedNote.note);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsComposerNoteSaving(false);
    }
  }

  async function handleDeleteComposerNote() {
    if (!user?.id || !composer?.id || !composerNote) {
      return;
    }

    setIsComposerNoteSaving(true);

    try {
      await deleteComposerNote({
        userId: user.id,
        composerId: composer.id,
      });
      setComposerNote(null);
      setComposerNoteDraft("");
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setIsComposerNoteSaving(false);
    }
  }

  if (!hasSupabaseCredentials) {
    return (
      <main className="page">
        <h1>{t("Composer profile")}</h1>
        <p className="text-muted">{t("Configure Supabase env variables to load composers.")}</p>
      </main>
    );
  }

  if (isLoading) {
    return (
      <main className="page">
        <div className="skeleton skeleton-title" />
        <div className="skeleton skeleton-line" />
        <div className="skeleton skeleton-line" />
      </main>
    );
  }

  if (!composer) {
    return (
      <main className="page">
        <h1>{t("Composer not found")}</h1>
        <p className="text-muted">
          {tRich(
            "If this artist is not present, you can suggest it in the <link>contact area</link>.",
            { link: <a href="#footer-contact" /> },
          )}
        </p>
        <Link className="btn" to="/browse">{t("Back to browse")}</Link>
      </main>
    );
  }

  const composerDisplayName = composer.complete_name || composer.name;
  const biography = getShortBio(composer.bio);

  return (
    <main className="page">
      <div className="composer-profile-head">
        {composer.portrait_url ? (
          <img
            src={composer.portrait_url}
            alt={t("Portrait of {name}", { name: composer.name })}
            className="composer-profile-image"
          />
        ) : (
          <div className="composer-profile-placeholder">{t("No portrait")}</div>
        )}

        <div>
          <h1>{composerDisplayName}</h1>
          <p className="text-muted">
            {t(composer.epoch || "Unknown epoch")}
            {composer.birth ? ` · ${composer.birth}` : ""}
            {composer.death ? ` - ${composer.death}` : ""}
          </p>
          {composer.complete_name &&
            composer.name !== composer.complete_name && (
              <p className="text-muted">{t("Listed as {name}", { name: composer.name })}</p>
            )}
          {composer.wikipedia_url && (
            <p>
              <a href={composer.wikipedia_url} target="_blank" rel="noreferrer">{t("Open Wikipedia source")}</a>
            </p>
          )}
          {isEnriching && (
            <p className="text-muted">{t("Fetching Wikipedia enrichment...")}</p>
          )}
          <p className="text-muted composer-contact-hint">
            {tRich("Missing an artist? Suggest it <link>here</link>.", {
              link: <a href="#footer-contact" />,
            })}
          </p>
          <p>
            <Link className="btn btn-small" to="/zibaldone">{t("Open Zibaldone index")}</Link>
          </p>
        </div>
      </div>

      {error && <div className="alert error">{t(error)}</div>}

      <section>
        <h2>{t("Biography")}</h2>
        <p
          ref={bioRef}
          className={`text-muted composer-bio-text ${isBioExpanded ? "is-expanded" : ""}`}
        >
          {biography ||
            t("No biography yet. Visit again to trigger lazy enrichment.")}
        </p>
        {biography && canExpandBio && (
          <button
            type="button"
            className="btn btn-small composer-bio-toggle"
            onClick={() => setIsBioExpanded((current) => !current)}
          >
            {isBioExpanded ? t("See less") : t("See more")}
          </button>
        )}
        {enrichmentNotice && <p className="text-muted">{enrichmentNotice}</p>}
      </section>

      <div className="tab-row" role="tablist" aria-label={t("Composer sections")}>
        <button
          className={`tab-btn ${activeTab === "works" ? "active" : ""}`}
          type="button"
          onClick={() => setActiveTab("works")}
        >{t("Works")}</button>
        <button
          className={`tab-btn ${activeTab === "notes" ? "active" : ""}`}
          type="button"
          onClick={() => setActiveTab("notes")}
        >{t("Notes")}</button>
      </div>

      {activeTab === "notes" && (
        <section className="composer-note-section">
          <h2>{t("Private composer note")}</h2>

          {!user ? (
            <p className="text-muted">{t("Sign in to save a private note for this composer.")}</p>
          ) : isComposerNoteLoading ? (
            <div className="table-skeleton">
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line" />
            </div>
          ) : (
            <form
              className="composer-note-form"
              onSubmit={handleSaveComposerNote}
            >
              <textarea
                className="textarea"
                maxLength={COMPOSER_NOTE_MAX_LENGTH}
                placeholder={t("Write your private note for this composer")}
                value={composerNoteDraft}
                onChange={(event) => setComposerNoteDraft(event.target.value)}
              />

              <div className="composer-note-actions">
                <span className="text-muted">
                  {composerNoteDraft.trim().length}/{COMPOSER_NOTE_MAX_LENGTH}
                </span>

                <div className="composer-note-buttons">
                  {composerNote && (
                    <button
                      className="btn btn-small"
                      type="button"
                      onClick={handleDeleteComposerNote}
                      disabled={isComposerNoteSaving}
                    >{t("Delete")}</button>
                  )}
                  <button
                    className="btn btn-small"
                    type="submit"
                    disabled={isComposerNoteSaving}
                  >
                    {isComposerNoteSaving
                      ? t("Saving...")
                      : composerNote
                        ? t("Update")
                        : t("Save")}
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>
      )}

      {activeTab === "works" && (
        <section className="works-section">
          <div className="page-header">
            <div>
              <h2>{t("All opus")}</h2>
              <p className="text-muted">
                {t("{count} works found.", { count: filteredWorks.length })}
                {savedAt && (
                  <>
                    {" "}
                    {t("Saved on this device on {date}.", {
                      date: formatDay(savedAt),
                    })}{" "}
                    <button
                      type="button"
                      className="text-btn"
                      disabled={isWorksLoading}
                      onClick={handleUpdateWorks}
                    >{t("Update")}</button>
                  </>
                )}
              </p>
            </div>
            <div className="works-toolbar">
              <input
                className="input"
                type="search"
                placeholder={t("Search works")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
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
                <option value={20}>{t("{count} / page", { count: 20 })}</option>
                <option value={50}>{t("{count} / page", { count: 50 })}</option>
              </select>
            </div>
          </div>

          <div className="filter-chip-row work-action-filter-row">
            <span className="text-muted">{t("Actions")}</span>
            <button
              className={`chip ${actionFilters.length === 0 ? "active" : ""}`}
              onClick={() => setActionFilters([])}
              type="button"
            >{t("Show all")}</button>
            {WORK_ACTION_FILTERS.map((category) => {
              const metadata = WORK_ACTION_METADATA[category];

              return (
                <button
                  key={category}
                  className={`chip ${actionFilters.includes(category) ? "active" : ""}`}
                  onClick={() => handleActionFilterToggle(category)}
                  type="button"
                >
                  {t(metadata.filterLabel)}
                </button>
              );
            })}
          </div>

          {isWorksLoading ? (
            <div className="table-skeleton">
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line" />
            </div>
          ) : (
            <>
              <ul className="work-list">
                {pagedWorks.map((work) => (
                  <li className="work-item" key={work.id}>
                    <div
                      className={`work-row-main ${expandedWorkId === work.id ? "is-expanded" : ""}`}
                    >
                      <div className="work-head">
                        <p className="work-title">{work.title}</p>
                        <span className="work-publication-date">
                          {t("Date: {date}", {
                            date: work.publication_year || t("TBD"),
                          })}
                        </span>
                        <div className="work-active-categories">
                          {getCategoryPills(workLogLookup.get(work.id)).map(
                            ({ category, label, count }) => (
                              <span
                                className={`active-category-pill active-${category}`}
                                key={label}
                              >
                                {t(label)}
                                {count > 1 && ` ×${count}`}
                              </span>
                            ),
                          )}
                        </div>
                      </div>

                      <div className="work-controls-row">
                        <button
                          aria-expanded={expandedWorkId === work.id}
                          aria-label={t("Toggle category controls for {title}", {
                            title: work.title,
                          })}
                          className={`btn btn-small work-toggle-btn ${expandedWorkId === work.id ? "expanded" : ""}`}
                          onClick={() =>
                            setExpandedWorkId((previous) =>
                              previous === work.id ? null : work.id,
                            )
                          }
                          type="button"
                        >
                          <IconStreamlineUltimateMusicOnOff1
                            aria-hidden="true"
                            height="18"
                            width="18"
                          />
                        </button>

                        <div
                          className={`category-row work-category-panel ${expandedWorkId === work.id ? "is-open" : ""}`}
                        >
                          {CATEGORY_ORDER.map((category) => {
                            const metadata = CATEGORIES[category];
                            const actionMetadata =
                              WORK_ACTION_METADATA[category];
                            const Icon = actionMetadata.icon;
                            const isActive = Boolean(
                              workLogLookup
                                .get(work.id)
                                ?.categories?.includes(category),
                            );

                            return (
                              <button
                                key={category}
                                className={`btn btn-small btn-${category} action-category-btn ${isActive ? "active" : ""}`}
                                onClick={() =>
                                  handleCategoryAction(
                                    work.id,
                                    work.title,
                                    category,
                                  )
                                }
                                title={t(actionMetadata.hint)}
                                aria-label={`${t(metadata.label)}. ${t(actionMetadata.hint)}`}
                                disabled={
                                  isSaving || expandedWorkId !== work.id
                                }
                                type="button"
                              >
                                <Icon
                                  aria-hidden="true"
                                  height="16"
                                  width="16"
                                />
                                <span>
                                  {t(
                                    category === "heard" &&
                                      isOnlyScheduled(
                                        workLogLookup.get(work.id),
                                      )
                                      ? "scheduled"
                                      : actionMetadata.actionLabel,
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="pagination-row">
                <button
                  className="btn btn-small"
                  disabled={currentPage <= 1}
                  onClick={() =>
                    setPage((previous) => Math.max(1, previous - 1))
                  }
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
        </section>
      )}

      <CategoryModal
        isOpen={modalState.isOpen}
        category={modalState.category}
        workId={modalState.workId}
        invitations={social.invitations}
        hasUsername={Boolean(social.username)}
        workTitle={modalState.workTitle}
        initialValues={modalState.initialValues}
        concerts={getConcerts(workLogLookup.get(modalState.workId))}
        placeOptions={placeOptions}
        onClose={() =>
          setModalState({
            isOpen: false,
            category: null,
            workId: null,
            workTitle: "",
            initialValues: {},
          })
        }
        onSave={handleModalSave}
        onRemove={handleModalRemove}
        canRemove={Boolean(
          modalState.workId &&
          modalState.category &&
          workLogLookup
            .get(modalState.workId)
            ?.categories?.includes(modalState.category),
        )}
      />
    </main>
  );
}

export default ComposerPage;
