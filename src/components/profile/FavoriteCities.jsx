import { useState } from "react";
import {
  addCity,
  getCityName,
  getCityNames,
  getSavedCities,
  MAX_CITIES,
} from "../../lib/bachtrack";
import { getLanguage, t } from "../../lib/i18n";
import { saveCities } from "../../services/accountService";
import NameField from "../NameField";

// Cities shown as links under every composer. Saved with the account.
function FavoriteCities({ user }) {
  const [cities, setCities] = useState(() => getSavedCities(user));
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const language = getLanguage();

  async function save(next) {
    setError("");
    setIsSaving(true);

    try {
      await saveCities(next);
      setCities(next);
      setName("");
      setIsAdding(false);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    save(addCity(cities, name));
  }

  return (
    <div className="favorite-cities">
      <span className="text-muted">{t("Favorite cities:")}</span>
      {cities.map((city) => {
        const label = getCityName(city, language);

        return (
          <button
            type="button"
            key={city}
            className="companion-chip is-new"
            aria-label={t("Remove {name}", { name: label })}
            disabled={isSaving}
            onClick={() => save(cities.filter((item) => item !== city))}
          >
            {label} ×
          </button>
        );
      })}
      {cities.length < MAX_CITIES && !isAdding && (
        <button
          type="button"
          className="companion-chip"
          onClick={() => setIsAdding(true)}
        >
          {t("+ Add")}
        </button>
      )}

      {isAdding && (
        <form onSubmit={handleSubmit}>
          <NameField
            names={getCityNames(language)}
            label={t("City")}
            placeholder={t("Choose or type a city")}
            required
            value={name}
            onChange={setName}
          />
          <button
            type="submit"
            className="btn btn-small btn-primary"
            disabled={isSaving}
          >
            {t("Save")}
          </button>
        </form>
      )}
      {error && <div className="alert error">{t(error)}</div>}
    </div>
  );
}

export default FavoriteCities;
