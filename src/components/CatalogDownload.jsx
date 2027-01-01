import { useState } from "react";
import {
  downloadComposers,
  downloadFullCatalog,
  removeLocalCatalog,
} from "../services/catalogService";
import { t } from "../lib/i18n";

// Small menu to keep works on the device. "selected" is the set of composers
// being chosen in the page, or null; without "onSelect" only all can be
// downloaded.
function CatalogDownload({
  downloadedCount,
  totalCount,
  onChange,
  selected = null,
  onSelect,
}) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const isComplete = totalCount > 0 && downloadedCount >= totalCount;
  const isBusy = progress !== null;

  async function run(action) {
    setError("");

    try {
      await action();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setProgress(null);
    }

    await onChange();
  }

  function handleDownloadAll() {
    setProgress(0);
    return run(() => downloadFullCatalog(setProgress));
  }

  function handleDownloadSelected() {
    setProgress(0);
    return run(async () => {
      await downloadComposers([...selected], setProgress);
      onSelect(null);
    });
  }

  if (selected) {
    return (
      <div className="catalog-download is-selecting">
        <span>
          {isBusy
            ? t("Downloading... {percent}%", {
                percent: Math.round(progress * 100),
              })
            : t("Tick the composers to download.")}
        </span>
        <span className="catalog-download-actions">
          <button
            type="button"
            className="btn btn-small"
            disabled={isBusy}
            onClick={() => onSelect(null)}
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            className="btn btn-small btn-primary"
            disabled={isBusy || selected.size === 0}
            onClick={handleDownloadSelected}
          >
            {t("Download ({count})", { count: selected.size })}
          </button>
        </span>
        {error && <div className="alert error">{t(error)}</div>}
      </div>
    );
  }

  return (
    <details className="catalog-download">
      <summary className="btn btn-small">
        {isBusy
          ? t("Downloading... {percent}%", {
              percent: Math.round(progress * 100),
            })
          : t("Download")}
      </summary>
      <div className="catalog-download-menu">
        <p className="text-muted">
          {t("{done} of {total} composers on this device.", {
            done: downloadedCount,
            total: totalCount,
          })}
        </p>
        {!isComplete && totalCount > 0 && (
          <button
            type="button"
            className="btn btn-small"
            disabled={isBusy}
            onClick={handleDownloadAll}
          >
            {t("All")}
          </button>
        )}
        {!isComplete && onSelect && (
          <button
            type="button"
            className="btn btn-small"
            disabled={isBusy}
            onClick={() => onSelect(new Set())}
          >
            {t("Choose")}
          </button>
        )}
        {downloadedCount > 0 && (
          <button
            type="button"
            className="btn btn-small"
            disabled={isBusy}
            title={t("Frees space on this device. Your journal is not touched.")}
            onClick={() => run(removeLocalCatalog)}
          >
            {t("Remove downloads")}
          </button>
        )}
        {error && <div className="alert error">{t(error)}</div>}
      </div>
    </details>
  );
}

export default CatalogDownload;
