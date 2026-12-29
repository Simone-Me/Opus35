import { useEffect, useState } from "react";
import { searchUsers } from "../services/socialService";
import { t } from "../lib/i18n";

const SEARCH_DELAY_MS = 300;
const MIN_QUERY_LENGTH = 2;

function UserSearch({ label, renderAction }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState({ query: "", users: [], error: "" });
  const trimmedQuery = query.trim().replace(/^@/, "");
  const canSearch = trimmedQuery.length >= MIN_QUERY_LENGTH;

  useEffect(() => {
    if (!canSearch) {
      return undefined;
    }

    let isCurrent = true;
    const timer = setTimeout(async () => {
      let next;

      try {
        const users = await searchUsers(trimmedQuery);
        next = { query: trimmedQuery, users: users || [], error: "" };
      } catch (searchError) {
        next = { query: trimmedQuery, users: [], error: searchError.message };
      }

      if (isCurrent) {
        setResult(next);
      }
    }, SEARCH_DELAY_MS);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [trimmedQuery, canSearch]);

  const isReady = canSearch && result.query === trimmedQuery;

  return (
    <div className="user-search">
      <input
        className="input"
        type="search"
        autoCapitalize="none"
        autoComplete="off"
        aria-label={label}
        placeholder={label}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          // Inside the concert form, Enter must not submit it.
          if (event.key === "Enter") {
            event.preventDefault();
          }
        }}
      />

      {canSearch && !isReady && <p className="text-muted">{t("Searching...")}</p>}
      {isReady && result.error && (
        <div className="alert error">{t(result.error)}</div>
      )}
      {isReady && !result.error && result.users.length === 0 && (
        <p className="text-muted">{t("No user found with this name.")}</p>
      )}

      {isReady && result.users.length > 0 && (
        <ul className="user-list">
          {result.users.map((person) => (
            <li className="user-row" key={person.id}>
              <span>@{person.username}</span>
              {renderAction(person)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default UserSearch;
