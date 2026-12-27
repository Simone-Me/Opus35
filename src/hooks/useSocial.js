import { useCallback, useEffect, useState } from "react";
import { getMyInvitations, getUsername } from "../services/socialService";

const REFRESH_INTERVAL_MS = 60000;

const EMPTY_STATE = {
  userId: null,
  username: "",
  invitations: [],
  isLoaded: false,
};

// Username and invitations of the signed-in user, refreshed every minute and
// whenever the tab becomes visible again.
export function useSocial(userId) {
  const [state, setState] = useState(EMPTY_STATE);

  const refresh = useCallback(async () => {
    if (!userId) {
      return;
    }

    try {
      const [username, invitations] = await Promise.all([
        getUsername(userId),
        getMyInvitations(),
      ]);
      setState({
        userId,
        username,
        invitations: invitations || [],
        isLoaded: true,
      });
    } catch (loadError) {
      // The journal must keep working if social features are unreachable.
      console.warn("Social features unavailable", loadError);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      return undefined;
    }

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
  }, [userId, refresh]);

  // Never show the previous account's data after switching user.
  const current = userId && state.userId === userId ? state : EMPTY_STATE;

  return { ...current, refresh };
}
