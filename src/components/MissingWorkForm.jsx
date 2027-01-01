import { useState } from "react";
import { t } from "../lib/i18n";
import { requestWorks } from "../services/requestService";

// Asks the creator of the app to add one work. Not a <form>: it also appears
// inside other forms.
function MissingWorkForm({ composer: initialComposer = "", title: initialTitle = "" }) {
  const [composer, setComposer] = useState(initialComposer);
  const [title, setTitle] = useState(initialTitle);
  const [isSending, setIsSending] = useState(false);
  const [isSent, setIsSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSend() {
    setIsSending(true);
    setError("");

    try {
      await requestWorks([{ composer, title }]);
      setIsSent(true);
    } catch (sendError) {
      setError(sendError.message);
    } finally {
      setIsSending(false);
    }
  }

  if (isSent) {
    return (
      <p className="alert">
        {t("Sent. The bell tells you when it is in the catalog.")}
      </p>
    );
  }

  return (
    <div className="missing-form">
      <p className="text-muted">
        {t("Not in the catalog? Ask the creator of the app to add it.")}
      </p>
      <input
        className="input"
        aria-label={t("Composer or choreographer")}
        placeholder={t("Composer or choreographer")}
        maxLength={120}
        value={composer}
        onChange={(event) => setComposer(event.target.value)}
      />
      <input
        className="input"
        aria-label={t("Title")}
        placeholder={t("Title")}
        maxLength={200}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <button
        type="button"
        className="btn btn-small"
        disabled={isSending || !composer.trim() || !title.trim()}
        onClick={handleSend}
      >
        {isSending ? t("Sending...") : t("Ask to add it")}
      </button>
      {error && <div className="alert error">{t(error)}</div>}
    </div>
  );
}

export default MissingWorkForm;
