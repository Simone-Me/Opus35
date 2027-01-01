import { useCallback, useEffect, useState } from "react";
import { getCatalogNotices } from "../services/requestService";

const REFRESH_INTERVAL_MS = 60 * 1000;
const EMPTY_NOTICES = { isAdmin: false, openCount: 0, answers: [] };

// Answers to the works asked for and, for the creator of the app, how many
// requests are waiting.
export function useCatalogNotices(userId) {
  const [state, setState] = useState({ userId: null, notices: EMPTY_NOTICES });

  const refresh = useCallback(async () => {
    if (!userId) {
      return;
    }

    try {
      const data = await getCatalogNotices();
      setState({
        userId,
        notices: {
          isAdmin: Boolean(data?.is_admin),
          openCount: data?.open_count || 0,
          answers: data?.answers || [],
        },
      });
    } catch (loadError) {
      console.warn("Unable to check catalog requests", loadError);
    }
  }, [userId]);

  useEffect(() => {
    function refreshIfVisible() {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }

    refreshIfVisible();
    const interval = setInterval(refreshIfVisible, REFRESH_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refresh]);

  return {
    notices: userId && state.userId === userId ? state.notices : EMPTY_NOTICES,
    refresh,
  };
}
