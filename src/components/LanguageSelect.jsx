import { getLanguage, LANGUAGES, setLanguage, t } from "../lib/i18n";

function LanguageSelect() {
  return (
    <select
      className="select language-select"
      aria-label={t("Language")}
      value={getLanguage()}
      onChange={(event) => {
        setLanguage(event.target.value, { save: true }).catch((loadError) =>
          console.warn("Language unavailable", loadError),
        );
      }}
    >
      {LANGUAGES.map((language) => (
        <option key={language.code} value={language.code}>
          {language.label}
        </option>
      ))}
    </select>
  );
}

export default LanguageSelect;
