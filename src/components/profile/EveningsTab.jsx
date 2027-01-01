import { useMemo, useState } from "react";
import { CREDIT_NAMES } from "../../lib/eveningFields";
import { createJournalCsv } from "../../lib/exportJournal";
import { t } from "../../lib/i18n";
import { fold } from "../../lib/importer/normalize";
import Pager from "../Pager";
import EveningItem from "./EveningItem";

const PAGE_SIZE = 25;

function getSearchText(evening) {
  return fold(
    [
      evening.place,
      ...CREDIT_NAMES.map((name) => evening[name]),
      ...evening.vocals.map((line) => line.name),
      ...evening.works.flatMap((work) => [
        work.composerName,
        work.title,
        ...work.ownVocals.map((line) => line.name),
      ]),
    ].join(" "),
  );
}

function downloadCsv(logs) {
  const url = URL.createObjectURL(
    new Blob([createJournalCsv(logs)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "opus35-concerts.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function EveningsTab({ logs, evenings, onEdit, onRemove }) {
  const [period, setPeriod] = useState("past");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const heardBefore = useMemo(() => {
    const dates = new Map();
    evenings
      .filter((evening) => evening.status === "attended")
      .forEach((evening) =>
        evening.works.forEach(({ workId }) =>
          dates.set(workId, [...(dates.get(workId) || []), evening.date]),
        ),
      );
    return dates;
  }, [evenings]);

  const upcoming = evenings.filter((evening) => evening.status === "scheduled");
  const past = evenings
    .filter((evening) => evening.status !== "scheduled")
    .reverse();
  const words = fold(query).split(/\s+/).filter(Boolean);
  const found = (period === "past" ? past : upcoming).filter((evening) => {
    const text = words.length > 0 ? getSearchText(evening) : "";
    return words.every((word) => text.includes(word));
  });
  const pageCount = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const shown = found.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function choosePeriod(value) {
    setPeriod(value);
    setPage(1);
  }

  return (
    <section>
      <input
        className="input"
        type="search"
        aria-label={t("Search work, artist or place")}
        placeholder={t("Search work, artist or place")}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setPage(1);
        }}
      />
      <div className="filter-chip-row sticker-filters">
        <button
          type="button"
          className={`chip ${period === "past" ? "active" : ""}`}
          aria-pressed={period === "past"}
          onClick={() => choosePeriod("past")}
        >
          {t("Attended")} <span className="text-muted">{past.length}</span>
        </button>
        <button
          type="button"
          className={`chip ${period === "upcoming" ? "active" : ""}`}
          aria-pressed={period === "upcoming"}
          onClick={() => choosePeriod("upcoming")}
        >
          {t("Scheduled")} <span className="text-muted">{upcoming.length}</span>
        </button>
      </div>

      {shown.map((evening, index) => {
        const year = evening.date.slice(0, 4);
        const isNewYear = year !== shown[index - 1]?.date.slice(0, 4);
        return (
          <div key={`${evening.status}-${evening.id}`}>
            {(index === 0 || isNewYear) && (
              <h3 className="entry-year">{year || t("No date")}</h3>
            )}
            <EveningItem
              evening={evening}
              heardBefore={heardBefore}
              onEdit={onEdit}
              onRemove={onRemove}
            />
          </div>
        );
      })}

      {found.length === 0 && (
        <p className="text-muted">{t("Nothing here yet.")}</p>
      )}
      <Pager page={currentPage} pageCount={pageCount} onChange={setPage} />

      {evenings.length > 0 && (
        <button
          type="button"
          className="btn btn-small export-btn"
          onClick={() => downloadCsv(logs)}
        >
          {t("Export concerts (CSV)")}
        </button>
      )}
    </section>
  );
}

export default EveningsTab;
