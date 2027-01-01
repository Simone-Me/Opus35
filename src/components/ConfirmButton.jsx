import { useEffect, useState } from "react";
import { t } from "../lib/i18n";

// Asks a second tap before something that cannot be undone.
function ConfirmButton({ onConfirm, children, ...props }) {
  const [isArmed, setIsArmed] = useState(false);

  useEffect(() => {
    if (!isArmed) {
      return undefined;
    }

    const timer = setTimeout(() => setIsArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [isArmed]);

  return (
    <button
      type="button"
      className={`btn btn-small ${isArmed ? "btn-logout-armed" : ""}`}
      onClick={() => {
        setIsArmed(!isArmed);

        if (isArmed) {
          onConfirm();
        }
      }}
      {...props}
    >
      {isArmed ? t("Tap again to confirm") : children}
    </button>
  );
}

export default ConfirmButton;
