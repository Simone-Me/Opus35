import { useState } from "react";
import { Link } from "react-router-dom";
import { formatDay, t, tRich } from "../lib/i18n";
import { getImportKind } from "../lib/importKinds";
import { forgetMatcher, saveItems } from "../services/importService";
import { closeAnswer, getPendingItems } from "../services/requestService";

function describeItem(item) {
  return [
    item.kind !== "concert" &&
      t(getImportKind(item.kind).format || "Wishlist"),
    formatDay(item.date),
    item.place || item.orchestra,
  ]
    .filter(Boolean)
    .join(" · ");
}

// In the bell: requests to answer, for the creator of the app, and the answers
// to the works asked for.
function CatalogNotices({ userId, catalog, onRefresh, onJournalChange }) {
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  async function close(answer, shouldAdd) {
    setBusyId(answer.request_id);
    setError("");

    try {
      if (shouldAdd) {
        await saveItems({
          userId,
          items: getPendingItems(answer.request_id).map((item) => ({
            ...item,
            works: [{ workId: answer.work_id }],
          })),
        });
        onJournalChange();
      }

      forgetMatcher();
      await closeAnswer(answer.request_id);
      await onRefresh();
    } catch (closeError) {
      setError(closeError.message);
    } finally {
      setBusyId("");
    }
  }

  return (
    <>
      {catalog.openCount > 0 && (
        <li className="notification-item is-new">
          <p>
            {t("Works to add to the catalog: {count}", {
              count: catalog.openCount,
            })}
          </p>
          <div className="notification-actions">
            <Link className="btn btn-small btn-primary" to="/requests">
              {t("Open the requests")}
            </Link>
          </div>
        </li>
      )}

      {error && (
        <li>
          <div className="alert error">{t(error)}</div>
        </li>
      )}

      {catalog.answers.map((answer) => {
        const items = answer.work_id ? getPendingItems(answer.request_id) : [];
        const values = {
          work: answer.work_title || answer.requested_title,
          composer: answer.composer_name,
        };
        return (
          <li className="notification-item is-new" key={answer.request_id}>
            <p>
              {tRich(
                answer.work_id
                  ? "<b>{work}</b> ({composer}) is now in the catalog."
                  : "<b>{work}</b> ({composer}) could not be added to the catalog.",
                { b: <strong /> },
                values,
              )}
            </p>
            {items.map((item, index) => (
              <p className="text-muted" key={index}>
                {describeItem(item)}
              </p>
            ))}
            <div className="notification-actions">
              {items.length > 0 && (
                <button
                  type="button"
                  className="btn btn-small btn-primary"
                  disabled={busyId !== ""}
                  onClick={() => close(answer, true)}
                >
                  {t("Add it to my journal")}
                </button>
              )}
              {answer.composer_id && items.length === 0 && (
                <Link
                  className="btn btn-small"
                  to={`/composer/${answer.composer_id}`}
                >
                  {t("Open")}
                </Link>
              )}
              <button
                type="button"
                className="btn btn-small"
                disabled={busyId !== ""}
                onClick={() => close(answer, false)}
              >
                {t("Close")}
              </button>
            </div>
          </li>
        );
      })}
    </>
  );
}

export default CatalogNotices;
