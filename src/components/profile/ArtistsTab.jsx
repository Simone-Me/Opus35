import { useMemo, useState } from "react";
import { getArtists, getPairKey, getSimilarArtists } from "../../lib/artists";
import { formatDay, t } from "../../lib/i18n";
import { fold } from "../../lib/importer/normalize";
import Pager from "../Pager";
import EveningItem from "./EveningItem";

const PAGE_SIZE = 24;
const MAX_PAIRS = 3;
const DISMISSED_KEY = "opus35-different-artists";

function readDismissed() {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISSED_KEY)) || []);
  } catch {
    return new Set();
  }
}

const isAttended = (evening) => evening.status === "attended";

function ArtistPage({ artist, onBack, onEdit, onRemove }) {
  const evenings = [...artist.evenings].sort((left, right) =>
    right.date.localeCompare(left.date),
  );

  return (
    <section>
      <button type="button" className="btn btn-small" onClick={onBack}>
        ← {t("All artists")}
      </button>
      <h2>{artist.name}</h2>
      <p className="text-muted">
        {artist.roles.map((role) => t(role)).join(", ")} ·{" "}
        {t("Evenings: {count}", { count: artist.attended })}
      </p>
      {evenings.map((evening) => (
        <EveningItem
          key={`${evening.status}-${evening.id}`}
          evening={evening}
          onEdit={onEdit}
          onRemove={onRemove}
        />
      ))}
    </section>
  );
}

// Everybody seen live, with the evenings where they were.
function ArtistsTab({ evenings, onRename, onEdit, onRemove }) {
  const [openKey, setOpenKey] = useState("");
  const [role, setRole] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("count");
  const [page, setPage] = useState(1);
  const [dismissed, setDismissed] = useState(readDismissed);
  const [isBusy, setIsBusy] = useState(false);

  const artists = useMemo(
    () =>
      getArtists(evenings)
        .map((artist) => ({
          ...artist,
          attended: artist.evenings.filter(isAttended).length,
        }))
        .filter((artist) => artist.attended > 0),
    [evenings],
  );
  const pairs = useMemo(
    () => getSimilarArtists(artists, dismissed),
    [artists, dismissed],
  );
  const roles = useMemo(
    () =>
      [...new Set(artists.flatMap((artist) => artist.roles))].sort(
        (left, right) => t(left).localeCompare(t(right)),
      ),
    [artists],
  );

  const opened = artists.find((artist) => artist.key === openKey);

  if (opened) {
    return (
      <ArtistPage
        artist={opened}
        onBack={() => setOpenKey("")}
        onEdit={onEdit}
        onRemove={onRemove}
      />
    );
  }

  const text = fold(query).trim();
  const found = artists
    .filter(
      (artist) =>
        (!role || artist.roles.includes(role)) && fold(artist.name).includes(text),
    )
    .sort(
      (left, right) =>
        (sort === "count" && right.attended - left.attended) ||
        left.name.localeCompare(right.name),
    );
  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);

  function keepApart(left, right) {
    const next = new Set([...dismissed, getPairKey(left, right)]);
    setDismissed(next);

    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify([...next]));
    } catch {
      // Without storage the question comes back on the next visit.
    }
  }

  async function join(from, to) {
    setIsBusy(true);
    await onRename(from, to.name);
    setIsBusy(false);
  }

  if (artists.length === 0) {
    return (
      <p className="text-muted">
        {t("Add orchestra, conductor or soloists to your concerts: the artists you have seen will appear here.")}
      </p>
    );
  }

  return (
    <section>
      {pairs.slice(0, MAX_PAIRS).map(([left, right]) => (
        <div className="same-artist" key={getPairKey(left, right)}>
          <p>{t("Is it the same artist?")}</p>
          <div className="filter-chip-row">
            <button
              type="button"
              className="btn btn-small"
              disabled={isBusy}
              onClick={() => join(right, left)}
            >
              {t('Yes, write "{name}"', { name: left.name })}
            </button>
            <button
              type="button"
              className="btn btn-small"
              disabled={isBusy}
              onClick={() => join(left, right)}
            >
              {t('Yes, write "{name}"', { name: right.name })}
            </button>
            <button
              type="button"
              className="btn btn-small"
              disabled={isBusy}
              onClick={() => keepApart(left, right)}
            >
              {t("They are different")}
            </button>
          </div>
        </div>
      ))}

      <div className="artist-filters">
        <input
          className="input"
          type="search"
          aria-label={t("Search artist")}
          placeholder={t("Search artist")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
        <select
          className="select"
          aria-label={t("Role")}
          value={role}
          onChange={(event) => {
            setRole(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("All roles")}</option>
          {roles.map((item) => (
            <option key={item} value={item}>
              {t(item)}
            </option>
          ))}
        </select>
        <select
          className="select"
          aria-label={t("Order")}
          value={sort}
          onChange={(event) => setSort(event.target.value)}
        >
          <option value="count">{t("Most seen")}</option>
          <option value="name">{t("A–Z")}</option>
        </select>
      </div>

      <p className="text-muted">{t("Artists: {count}", { count: found.length })}</p>
      <ul className="artist-grid">
        {found
          .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
          .map((artist) => {
            const last = artist.evenings.filter(isAttended).at(-1);
            return (
              <li key={artist.key}>
                <button
                  type="button"
                  className="artist-card"
                  onClick={() => setOpenKey(artist.key)}
                >
                  <span className="entry-main">
                    <span className="entry-title">{artist.name}</span>
                    <span className="text-muted">
                      {artist.roles.map((item) => t(item)).join(", ")}
                      {last.date && ` · ${formatDay(last.date)}`}
                    </span>
                  </span>
                  <span
                    className="artist-count"
                    aria-label={t("Evenings: {count}", { count: artist.attended })}
                  >
                    {artist.attended}
                  </span>
                </button>
              </li>
            );
          })}
      </ul>
      <Pager page={currentPage} pageCount={pageCount} onChange={setPage} />
    </section>
  );
}

export default ArtistsTab;
