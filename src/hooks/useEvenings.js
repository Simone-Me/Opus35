import { useCallback, useEffect, useState } from "react";
import { getEveningsToConfirm } from "../lib/concerts";
import { getSuggestions } from "../lib/suggestions";
import { getUserLogs } from "../services/logService";

const EMPTY = { userId: null, evenings: [], suggestions: {} };

// Scheduled concerts whose day has passed, waiting for "did you go?". Checked
// at start, when the journal changes and when the user comes back to the app.
// The same read gives the names that the forms suggest.
export function useEvenings(userId, journalVersion) {
  const [state, setState] = useState(EMPTY);

  const refresh = useCallback(async () => {
    if (!userId) {
      return;
    }

    try {
      const logs = await getUserLogs(userId);
      setState({
        userId,
        evenings: getEveningsToConfirm(logs),
        suggestions: getSuggestions(logs),
      });
    } catch (loadError) {
      console.warn("Unable to check scheduled concerts", loadError);
    }
  }, [userId]);

  useEffect(() => {
    function refreshIfVisible() {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }

    refreshIfVisible();
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () =>
      document.removeEventListener("visibilitychange", refreshIfVisible);
  }, [refresh, journalVersion]);

  const { evenings, suggestions } =
    userId && state.userId === userId ? state : EMPTY;

  return { evenings, suggestions, refresh };
}
