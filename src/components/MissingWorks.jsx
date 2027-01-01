import { useMemo, useState } from "react";
import { t } from "../lib/i18n";
import { requestWorks } from "../services/requestService";

const getKey = (work) => `${work.composer}|${work.title}`.toLowerCase();

// All the works of an import that the catalog does not have, grouped by
// composer, to send in one message.
function MissingWorks({ items }) {
  const [excluded, setExcluded] = useState(() => new Set());
  const [sent, setSent] = useState(() => new Set());
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const groups = useMemo(() => {
    const works = new Map();
    items.forEach((item) =>
      item.unknown.forEach(({ text, composerName, title }) => {
        const work = { composer: composerName, title: title || text };
        const key = getKey(work);
        works.set(key, {
          ...work,
          key,
          items: [...(works.get(key)?.items || []), item],
        });
      }),
    );
    const byComposer = new Map();
    works.forEach((work) =>
      byComposer.set(work.composer, [
        ...(byComposer.get(work.composer) || []),
        work,
      ]),
    );
    return [...byComposer].sort(([left], [right]) => left.localeCompare(right));
  }, [items]);

  const waiting = groups
    .flatMap(([, works]) => works)
    .filter((work) => !sent.has(work.key));
  const chosen = waiting.filter((work) => !excluded.has(work.key));

  if (groups.length === 0) {
    return null;
  }

  async function handleSend() {
    setIsSending(true);
    setError("");

    try {
      const batch = chosen.slice(0, 100);
      await requestWorks(
        batch.flatMap(({ composer, title, items: owners }) =>
          owners.map((item) => ({
            composer,
            title,
            // Only what is needed to add the work later, without its text.
            item: { ...item, works: [], unknown: [], choice: undefined },
          })),
        ),
      );
      setSent(new Set([...sent, ...batch.map((work) => work.key)]));
    } catch (sendError) {
      setError(sendError.message);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <section className="social-card missing-works">
      <h3>{t("Not in the catalog")}</h3>
      {waiting.length === 0 ? (
        <p>{t("Sent. The bell tells you when it is in the catalog.")}</p>
      ) : (
        <>
          <p className="text-muted">
            {t(
              "Ask the creator of the app to add these works. Only composer and title are sent. The bell then lets you add them to the right concert.",
            )}
          </p>
          {groups.map(([composer, works]) => (
            <div key={composer}>
              <h4>{composer || t("Unknown composer")}</h4>
              <ul className="check-list">
                {works
                  .filter((work) => !sent.has(work.key))
                  .map((work) => (
                    <li key={work.key}>
                      <label>
                        <input
                          type="checkbox"
                          checked={!excluded.has(work.key)}
                          onChange={() => {
                            const next = new Set(excluded);

                            if (!next.delete(work.key)) {
                              next.add(work.key);
                            }

                            setExcluded(next);
                          }}
                        />
                        {work.title}
                      </label>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
          <button
            type="button"
            className="btn"
            disabled={isSending || chosen.length === 0}
            onClick={handleSend}
          >
            {isSending
              ? t("Sending...")
              : t("Ask to add them: {count}", { count: chosen.length })}
          </button>
        </>
      )}
      {error && <div className="alert error">{t(error)}</div>}
    </section>
  );
}

export default MissingWorks;
