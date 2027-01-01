import { t } from "../lib/i18n";

function Pager({ page, pageCount, onChange }) {
  if (pageCount <= 1) {
    return null;
  }

  return (
    <nav className="pagination-row" aria-label={t("Pages")}>
      <button
        type="button"
        className="btn btn-small"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        {t("Prev")}
      </button>
      <span className="text-muted">
        {t("Page {page} / {total}", { page, total: pageCount })}
      </span>
      <button
        type="button"
        className="btn btn-small"
        disabled={page >= pageCount}
        onClick={() => onChange(page + 1)}
      >
        {t("Next")}
      </button>
    </nav>
  );
}

export default Pager;
