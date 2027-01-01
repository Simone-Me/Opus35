import { useEffect, useId, useRef, useState } from "react";
import IconArrow from "~icons/streamline-ultimate/arrow-button-right-1";
import { useSuggestions } from "../hooks/useSuggestions";
import { t } from "../lib/i18n";
import { filterSuggestions } from "../lib/suggestions";

// Text field with the names already used in the journal. The arrow shows them
// all, typing filters them, and a name never used before is offered as new.
// "field" is a key of getSuggestions; "names" replaces those of the journal.
function NameField({
  field,
  names: ownNames,
  label,
  value,
  onChange,
  placeholder,
  required,
}) {
  const journalNames = useSuggestions(field);
  const names = ownNames || journalNames;
  const [isOpen, setIsOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();

  const { matches, newName } = filterSuggestions(
    names,
    isFiltering ? value : "",
  );
  const options = newName ? [...matches, newName] : matches;

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function closeIfOutside(event) {
      if (!rootRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }

    listRef.current?.scrollIntoView({ block: "nearest" });
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("focusin", closeIfOutside);

    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("focusin", closeIfOutside);
    };
  }, [isOpen]);

  useEffect(() => {
    listRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function openAll() {
    setIsFiltering(false);
    setActiveIndex(-1);
    setIsOpen(true);
  }

  function select(name) {
    onChange(name);
    setIsOpen(false);
  }

  function handleKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();

      if (!isOpen) {
        openAll();
      } else if (options.length > 0) {
        const step = event.key === "ArrowDown" ? 1 : -1;
        const start = activeIndex < 0 && step < 0 ? 0 : activeIndex;
        setActiveIndex((start + step + options.length) % options.length);
      }
    } else if (event.key === "Enter" && isOpen) {
      // With the list open, Enter closes it instead of saving the form.
      event.preventDefault();
      if (activeIndex >= 0) {
        select(options[activeIndex]);
      } else {
        setIsOpen(false);
      }
    } else if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      setIsOpen(false);
    }
  }

  return (
    <div className="name-field" ref={rootRef}>
      <input
        className="input"
        type="text"
        role="combobox"
        autoComplete="off"
        maxLength={140}
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={
          isOpen && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined
        }
        placeholder={placeholder}
        required={required}
        value={value || ""}
        onChange={(event) => {
          onChange(event.target.value);
          setIsFiltering(true);
          setActiveIndex(-1);
          setIsOpen(true);
        }}
        onKeyDown={handleKeyDown}
      />
      <button
        type="button"
        className={`name-field-arrow ${isOpen ? "is-open" : ""}`}
        tabIndex={-1}
        aria-label={t("Show the list: {label}", { label })}
        onClick={() => (isOpen ? setIsOpen(false) : openAll())}
      >
        <IconArrow aria-hidden="true" height="14" width="14" />
      </button>

      {isOpen && (options.length > 0 || !isFiltering) && (
        <ul
          className="name-field-list"
          id={listId}
          ref={listRef}
          role="listbox"
          aria-label={label}
          // Keeps the cursor in the field while choosing.
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.length === 0 && (
            <li className="name-field-empty" role="presentation">
              {t("Nothing in your journal yet: type a name.")}
            </li>
          )}
          {options.map((name, index) => {
            const isNew = Boolean(newName) && index === matches.length;

            return (
              <li
                key={isNew ? "new" : name}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                className={isNew ? "is-new" : ""}
                onClick={() => select(name)}
              >
                {isNew ? (
                  <>
                    “{name}” <span className="text-muted">{t("new")}</span>
                  </>
                ) : (
                  name
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default NameField;
