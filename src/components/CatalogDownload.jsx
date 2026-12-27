import { useState } from "react";
import { downloadFullCatalog, removeLocalCatalog } from "../services/catalogService";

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
          ? `Downloading... ${Math.round(progress * 100)}%`
          : `${downloadedCount} of ${totalCount} composers on this device.`}
      </span>
      {!isComplete && totalCount > 0 && (
        <button
          type="button"
          className="btn btn-small"
          disabled={progress !== null}
          onClick={handleDownload}
        >
          Download all works
        </button>
      )}
      {downloadedCount > 0 && progress === null && (
        <button
          type="button"
          className="btn btn-small"
          title="Frees space on this device. Your journal is not touched."
          onClick={handleRemove}
        >
          Remove downloads
        </button>
      )}
      {error && <div className="alert error">{error}</div>}
    </div>
  );
}

export default CatalogDownload;
