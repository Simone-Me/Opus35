import { SOLOIST_ROLES } from "../lib/eveningFields";
import { t } from "../lib/i18n";

// lines: [{ role, name }]
function SoloistLines({ lines, onChange }) {
  function update(index, changes) {
    onChange(
      lines.map((line, position) =>
        position === index ? { ...line, ...changes } : line,
      ),
    );
  }

  return (
    <div className="choir-grid">
      {lines.map((line, index) => (
        <div className="choir-row" key={line.id || index}>
          <select
            className="select"
            aria-label={t("Role")}
            value={line.role || "Other"}
            onChange={(event) => update(index, { role: event.target.value })}
          >
            {SOLOIST_ROLES.map((role) => (
              <option key={role} value={role}>
                {t(role)}
              </option>
            ))}
          </select>
          <input
            className="input"
            maxLength={140}
            aria-label={t("Name(s) of singer, soloist, or choir")}
            placeholder={t("Name(s) of singer, soloist, or choir")}
            type="text"
            value={line.name || ""}
            onChange={(event) => update(index, { name: event.target.value })}
          />
          <button
            className="btn btn-small"
            type="button"
            onClick={() =>
              onChange(lines.filter((_, position) => position !== index))
            }
          >
            {t("Remove")}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-small"
        onClick={() => onChange([...lines, { role: "Solo", name: "" }])}
      >
        {t("Add a singer or soloist")}
      </button>
    </div>
  );
}

export default SoloistLines;
