import { Link } from "react-router-dom";
import UserSearch from "./UserSearch";
import { t, tRich } from "../lib/i18n";

function CompanionField({
  concertDate,
  companions,
  invitees,
  onChange,
  hasUsername,
}) {
  const takenIds = new Set([
    ...companions.map((item) => item.other_user_id),
    ...invitees.map((item) => item.id),
  ]);

  return (
    <div className="form-field companion-field">
      <span>{t("With")}</span>

      {(companions.length > 0 || invitees.length > 0) && (
        <div className="companion-chips">
          {companions.map((item) => (
            <span className="companion-chip" key={item.id}>
              @{item.other_username}
              {item.status === "pending" ? t(" (waiting)") : ""}
            </span>
          ))}
          {invitees.map((person) => (
            <button
              type="button"
              className="companion-chip is-new"
              key={person.id}
              aria-label={t("Do not invite {name}", { name: person.username })}
              onClick={() =>
                onChange(invitees.filter((item) => item.id !== person.id))
              }
            >
              @{person.username} ×
            </button>
          ))}
        </div>
      )}

      {!hasUsername ? (
        <p className="text-muted">
          {tRich(
            "<link>Choose a username</link> to add the people who were with you.",
            { link: <Link to="/social" /> },
          )}
        </p>
      ) : !concertDate ? (
        <p className="text-muted">{t("Add the date to invite someone.")}</p>
      ) : (
        <>
          <UserSearch
            label={t("Search a username")}
            renderAction={(person) => (
              <button
                type="button"
                className="btn btn-small"
                disabled={takenIds.has(person.id)}
                onClick={() => onChange([...invitees, person])}
              >
                {takenIds.has(person.id) ? t("Added") : t("Add")}
              </button>
            )}
          />
          <p className="text-muted">{t("They receive a request when you save. Your comment is not shared.")}</p>
        </>
      )}
    </div>
  );
}

export default CompanionField;
