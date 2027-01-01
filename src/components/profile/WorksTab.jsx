import { useMemo, useState } from "react";
import { getConcerts, getConcertStatus } from "../../lib/concerts";
import { formatDay, msg, t } from "../../lib/i18n";
import { fold } from "../../lib/importer/normalize";
import { getRecords } from "../../lib/records";
import ConfirmButton from "../ConfirmButton";
import Pager from "../Pager";
import StickerIcon from "./StickerIcon";
import { countStickers, STICKERS } from "./stickers";

const PAGE_SIZE = 25;
const STATUS_LABELS = {
  scheduled: msg("Scheduled"),
  toConfirm: msg("To confirm"),
};

function getComposerName(work) {
  const composer = Array.isArray(work?.composers)
    ? work.composers[0]
    : work?.composers;
  return composer?.name || t("Unknown composer");
}

const joinDetails = (values) => values.filter(Boolean).join(" · ");

// The line under the title: when and where, without opening the work.
function getSummary(log) {
  const concerts = getConcerts(log);
  const attended = concerts.filter(
    (concert) => getConcertStatus(concert) === "attended",
  );
  const [shown] = attended.length > 0 ? attended : concerts.slice(-1);
  return shown ? joinDetails([formatDay(shown.date), shown.place]) : "";
}

function getLatestDate(log) {
  return getConcerts(log)[0]?.date || log.updated_at.slice(0, 10);
}

function WorkEntry({ text, label, onEdit, onRemove }) {
  return (
    <li className="entry-line">
      <span>
        {label && <strong>{label} </strong>}
        {text}
      </span>
      <span className="user-row-actions">
        {onEdit && (
          <button type="button" className="btn btn-small" onClick={onEdit}>
            {t("Edit")}
          </button>
        )}
        <ConfirmButton onConfirm={onRemove}>{t("Delete")}</ConfirmButton>
      </span>
    </li>
  );
}

// One line for each work, with a symbol for everything it is.
function WorksTab({ logs, getCompanions, onEdit, onRemove }) {
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const rows = useMemo(
    () =>
      logs
        .map((log) => ({
          log,
          counts: countStickers(log),
          composerName: getComposerName(log.works),
          text: fold(`${getComposerName(log.works)} ${log.works?.title || ""}`),
        }))
        .sort((left, right) =>
          getLatestDate(right.log).localeCompare(getLatestDate(left.log)),
        ),
    [logs],
  );
  const words = fold(query).split(/\s+/).filter(Boolean);
  const found = rows.filter(
    (row) =>
      (!filter || row.counts[filter] > 0) &&
      words.every((word) => row.text.includes(word)),
  );
  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);

  return (
    <section>
      <input
        className="input"
        type="search"
        aria-label={t("Search composer and title")}
        placeholder={t("Search composer and title")}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setPage(1);
        }}
      />
      <div className="filter-chip-row sticker-filters">
        {STICKERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className={`chip sticker-chip ${filter === key ? "active" : ""}`}
            aria-pressed={filter === key}
            onClick={() => {
              setFilter(filter === key ? "" : key);
              setPage(1);
            }}
          >
            <StickerIcon name={key} />
            {t(label)}
            <span className="text-muted">
              {rows.filter((row) => row.counts[key] > 0).length}
            </span>
          </button>
        ))}
      </div>

      <ul className="entry-list">
        {found
          .slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
          .map(({ log, counts, composerName }) => (
            <li key={log.id}>
              <details className="entry">
                <summary>
                  <span className="entry-main">
                    <span className="entry-title">
                      {log.works?.title || t("Untitled work")}
                    </span>
                    <span className="text-muted">
                      {joinDetails([composerName, getSummary(log)])}
                    </span>
                  </span>
                  <span className="entry-stickers">
                    {STICKERS.filter(({ key }) => counts[key] > 0).map(
                      ({ key, label }) => (
                        <span
                          key={key}
                          className={`sticker is-${key}`}
                          role="img"
                          aria-label={`${t(label)}: ${counts[key]}`}
                          title={t(label)}
                        >
                          <StickerIcon name={key} />
                          {counts[key] > 1 && counts[key]}
                        </span>
                      ),
                    )}
                  </span>
                </summary>
                <ul className="entry-lines">
                  {getConcerts(log).map((concert) => (
                    <WorkEntry
                      key={concert.id}
                      label={t(
                        STATUS_LABELS[getConcertStatus(concert)] || "Attended",
                      )}
                      text={joinDetails([
                        concert.date ? formatDay(concert.date) : t("No date"),
                        concert.place,
                        concert.orchestra,
                        concert.conductor,
                        getCompanions(log.work_id, concert.date),
                        concert.comment,
                      ])}
                      onEdit={() => onEdit(log, "heard", concert)}
                      onRemove={() => onRemove(log, "heard", concert)}
                    />
                  ))}
                  {getRecords(log).map((record) => (
                    <WorkEntry
                      key={record.id}
                      label={t(record.format || "Record")}
                      text={joinDetails([
                        record.orchestra,
                        record.conductor,
                        record.place,
                        record.comment,
                        record.dateBought &&
                          t("bought on {date}", {
                            date: formatDay(record.dateBought),
                          }),
                      ])}
                      onEdit={() => onEdit(log, "bought", record)}
                      onRemove={() => onRemove(log, "bought", record)}
                    />
                  ))}
                  {["favorite", "alert"]
                    .filter((category) => log.categories.includes(category))
                    .map((category) => (
                      <WorkEntry
                        key={category}
                        label={t(category === "alert" ? "Wishlist" : "Favorite")}
                        onRemove={() => onRemove(log, category)}
                      />
                    ))}
                </ul>
              </details>
            </li>
          ))}
      </ul>

      {found.length === 0 && (
        <p className="text-muted">{t("Nothing here yet.")}</p>
      )}
      <Pager page={currentPage} pageCount={pageCount} onChange={setPage} />
    </section>
  );
}

export default WorksTab;
