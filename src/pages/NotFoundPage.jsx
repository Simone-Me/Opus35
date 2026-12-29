import { Link } from "react-router-dom";
import { t } from "../lib/i18n";

function NotFoundPage() {
  return (
    <main className="page">
      <h1>{t("Page not found")}</h1>
      <p className="text-muted">{t("This route is not configured yet.")}</p>
      <p>
        <Link className="btn" to="/browse">{t("Go to browse")}</Link>
      </p>
    </main>
  );
}

export default NotFoundPage;
