import { t } from "../lib/i18n";
import { SAME_DAY_ACTIONS } from "../lib/sameDayActions";

const MAX_TITLES = 4;

function describe({ place, works }) {
  const titles = works
    .slice(0, MAX_TITLES)
    .map((work) => `${work.composerName}: ${work.title.trim()}`);
  const others = works.length - titles.length;
  return [place, ...titles, others > 0 && `+${others}`]
    .filter(Boolean)
    .join(" · ");
}

// Shown under an imported concert when the journal has one on the same day.
function SameDayChoice({ name, options, target, action, onChoose }) {
  const help = SAME_DAY_ACTIONS.find((item) => item.value === action)?.help;

  return (
    <fieldset className="same-day">
      <legend>{t("You already have a concert on this day")}</legend>

      {options.length > 1 ? (
        <select
          className="select"
          aria-label={t("Concert already saved")}
          value={target.id}
          onChange={(event) => onChoose({ targetId: event.target.value })}
        >
          {options.map((saved) => (
            <option key={saved.id} value={saved.id}>
              {describe(saved)}
            </option>
          ))}
        </select>
      ) : (
        <p>{describe(target)}</p>
      )}

      <div className="same-day-actions">
        {SAME_DAY_ACTIONS.map(({ value, label }) => (
          <label key={value}>
            <input
              type="radio"
              name={`same-day-${name}`}
              checked={action === value}
              onChange={() => onChoose({ action: value, targetId: target.id })}
            />
            {t(label)}
          </label>
        ))}
      </div>

      {help && <p className="text-muted">{t(help)}</p>}
    </fieldset>
  );
}

export default SameDayChoice;
