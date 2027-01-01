import { CREDIT_FIELDS } from "../../lib/eveningFields";
import { formatDay, t } from "../../lib/i18n";
import ConfirmButton from "../ConfirmButton";

const MAX_COMPOSERS = 3;

// One work: its title. More works: their composers.
function getTitle({ works }) {
  if (works.length === 1) {
    return works[0].title;
  }

  const composers = [...new Set(works.map((work) => work.composerName))];
  const others = composers.length - MAX_COMPOSERS;
  return (
    composers.slice(0, MAX_COMPOSERS).join(", ") + (others > 0 ? ` +${others}` : "")
  );
}

// heardBefore: work id -> dates of the concerts already attended.
function EveningItem({ evening, heardBefore, isOpen, onEdit, onRemove }) {
  const credits = CREDIT_FIELDS.filter(({ name }) => evening[name]);

  return (
    <details className="entry" open={isOpen}>
      <summary>
        <span className="entry-main">
          <span className="entry-title">{getTitle(evening)}</span>
          <span className="text-muted">
            {[
              evening.date ? formatDay(evening.date) : t("No date"),
              evening.place,
              evening.conductor || evening.choreographer,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        {evening.status !== "attended" && (
          <span className="active-category-pill active-scheduled">
            {t(evening.status === "toConfirm" ? "To confirm" : "Scheduled")}
          </span>
        )}
      </summary>

      <ul className="evening-works">
        {evening.works.map((work) => {
          const dates = heardBefore?.get(work.workId) || [];
          return (
            <li key={work.concertId + work.workId}>
              {work.title}
              <span className="text-muted"> · {work.composerName}</span>
              {work.ownVocals?.length > 0 && (
                <span className="text-muted">
                  {" · "}
                  {work.ownVocals
                    .map((line) => `${line.name} (${t(line.role)})`)
                    .join(", ")}
                </span>
              )}
              {evening.status === "scheduled" && dates.length > 0 && (
                <span className="heard-before">
                  {t("Already heard: {count}, last on {date}", {
                    count: dates.length,
                    date: formatDay(dates.at(-1)) || t("No date"),
                  })}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      {(credits.length > 0 || evening.vocals.length > 0) && (
        <dl className="credits">
          {credits.map(({ name, label }) => (
            <div key={name}>
              <dt>{t(label)}</dt>
              <dd>{evening[name]}</dd>
            </div>
          ))}
          {evening.vocals.map((line, index) => (
            <div key={index}>
              <dt>{t(line.role)}</dt>
              <dd>{line.name}</dd>
            </div>
          ))}
        </dl>
      )}

      {onEdit && (
        <div className="entry-actions">
          <button
            type="button"
            className="btn btn-small"
            onClick={() => onEdit(evening)}
          >
            {t("Edit")}
          </button>
          <ConfirmButton onConfirm={() => onRemove(evening)}>
            {t("Delete")}
          </ConfirmButton>
        </div>
      )}
    </details>
  );
}

export default EveningItem;
