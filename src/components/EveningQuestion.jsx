import { useState } from "react";
import { formatDay, t } from "../lib/i18n";

const VISIBLE_WORKS = 4;

// "Did you go?", asked once the day of a scheduled concert has passed.
function EveningQuestion({ evening, isDisabled, onConfirm, onCorrect, onMissed }) {
  const [isMissedArmed, setIsMissedArmed] = useState(false);
  const hiddenCount = evening.works.length - VISIBLE_WORKS;

  return (
    <li className="notification-item is-new">
      <p>
        <strong>{t("Did you go to this concert?")}</strong>
      </p>
      <p className="text-muted">
        {[formatDay(evening.date), evening.place, evening.orchestra, evening.conductor]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <ul className="evening-works">
        {evening.works.slice(0, VISIBLE_WORKS).map((work) => (
          <li key={work.workId}>
            {work.composerName}: {work.title}
          </li>
        ))}
        {hiddenCount > 0 && <li>{t("and {count} more", { count: hiddenCount })}</li>}
      </ul>
      <div className="notification-actions">
        <button
          type="button"
          className="btn btn-small btn-primary"
          disabled={isDisabled}
          onClick={onConfirm}
        >
          {t("Yes, all correct")}
        </button>
        <button
          type="button"
          className="btn btn-small"
          disabled={isDisabled}
          onClick={onCorrect}
        >
          {t("Yes, but correct it")}
        </button>
        <button
          type="button"
          className={`btn btn-small ${isMissedArmed ? "btn-logout-armed" : ""}`}
          disabled={isDisabled}
          onClick={() => (isMissedArmed ? onMissed() : setIsMissedArmed(true))}
        >
          {isMissedArmed
            ? t("Remove it from my journal")
            : t("I did not go")}
        </button>
      </div>
    </li>
  );
}

export default EveningQuestion;
