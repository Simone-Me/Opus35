import { useCallback, useEffect, useState } from "react";
import { getEveningsToConfirm } from "../lib/concerts";
import { getUserLogs } from "../services/logService";

// Scheduled concerts whose day has passed, waiting for "did you go?". Checked
// at start, when the journal changes and when the user comes back to the app.
export function useEvenings(userId, journalVersion) {
  const [state, setState] = useState({ userId: null, evenings: [] });

  const refresh = useCallback(async () => {
    if (!userId) {
      return;
    }

    try {
      const logs = await getUserLogs(userId);
      setState({ userId, evenings: getEveningsToConfirm(logs) });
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

  return {
    evenings: userId && state.userId === userId ? state.evenings : [],
    refresh,
  };
}
