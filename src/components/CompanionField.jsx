import { Link } from "react-router-dom";
import UserSearch from "./UserSearch";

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
      <span>With</span>

      {(companions.length > 0 || invitees.length > 0) && (
        <div className="companion-chips">
          {companions.map((item) => (
            <span className="companion-chip" key={item.id}>
              @{item.other_username}
              {item.status === "pending" ? " (waiting)" : ""}
            </span>
          ))}
          {invitees.map((person) => (
            <button
              type="button"
              className="companion-chip is-new"
              key={person.id}
              aria-label={`Do not invite ${person.username}`}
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
          <Link to="/social">Choose a username</Link> to add the people who were
          with you.
        </p>
      ) : !concertDate ? (
        <p className="text-muted">Add the date to invite someone.</p>
      ) : (
        <>
          <UserSearch
            label="Search a username"
            renderAction={(person) => (
              <button
                type="button"
                className="btn btn-small"
                disabled={takenIds.has(person.id)}
                onClick={() => onChange([...invitees, person])}
              >
                {takenIds.has(person.id) ? "Added" : "Add"}
              </button>
            )}
          />
          <p className="text-muted">
            They receive a request when you save. Your comment is not shared.
          </p>
        </>
      )}
    </div>
  );
}

export default CompanionField;
