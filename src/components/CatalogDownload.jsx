import { useState } from "react";
import { downloadFullCatalog, removeLocalCatalog } from "../services/catalogService";
import { t } from "../lib/i18n";

function CatalogDownload({ downloadedCount, totalCount, onChange }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const isComplete = totalCount > 0 && downloadedCount >= totalCount;

  async function handleDownload() {
    setError("");
    setProgress(0);

    try {
      await downloadFullCatalog(setProgress);
      await onChange();
    } catch (downloadError) {
      setError(downloadError.message);
    } finally {
      setProgress(null);
    }
  }

  async function handleRemove() {
    setError("");

    try {
      await removeLocalCatalog();
      await onChange();
    } catch (removeError) {
      setError(removeError.message);
    }
  }

  return (
    <div className="catalog-download">
      <span className="text-muted">
        {progress !== null
          ? t("Downloading... {percent}%", { percent: Math.round(progress * 100) })
          : t("{done} of {total} composers on this device.", { done: downloadedCount, total: totalCount })}
      </span>
      {!isComplete && totalCount > 0 && (
        <button
          type="button"
          className="btn btn-small"
          disabled={progress !== null}
          onClick={handleDownload}
        >{t("Download all works")}</button>
      )}
      {downloadedCount > 0 && progress === null && (
        <button
          type="button"
          className="btn btn-small"
          title={t("Frees space on this device. Your journal is not touched.")}
          onClick={handleRemove}
        >{t("Remove downloads")}</button>
      )}
      {error && <div className="alert error">{error}</div>}
    </div>
  );
}

export default CatalogDownload;
