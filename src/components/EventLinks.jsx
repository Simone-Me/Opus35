import { Link } from "react-router-dom";
import { getCityName, getEventsUrl, getSavedCities } from "../lib/bachtrack";
import { getLanguage, t } from "../lib/i18n";

// Next events of a composer on Bachtrack: anywhere and in the favorite cities.
function EventLinks({ composer, user }) {
  const language = getLanguage();
  const cities = getSavedCities(user);

  return (
    <p className="event-links">
      <span className="text-muted">{t("Next concerts on Bachtrack:")}</span>
      {["", ...cities].map((city) => (
        <a
          key={city}
          href={getEventsUrl(composer, language, city)}
          target="_blank"
          rel="noreferrer"
        >
          {city ? getCityName(city, language) : t("Anywhere")}
        </a>
      ))}
      {user && cities.length === 0 && (
        <Link className="text-muted" to="/profile">
          {t("+ your city")}
        </Link>
      )}
    </p>
  );
}

export default EventLinks;
