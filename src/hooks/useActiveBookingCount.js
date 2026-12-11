import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import authService from "../services/authService";
import bookingService from "../services/bookingService";

// Bookings that are live right now or coming up: shown as a badge on the
// Bookings tab so guests and hosts notice them.
const ACTIVE_STATUSES = new Set(["CONFIRMED", "RESERVED", "ONGOING"]);

export const countActiveBookings = (bookings = []) =>
  (Array.isArray(bookings) ? bookings : []).filter(
    (b) => !b?.isDeleted && ACTIVE_STATUSES.has(String(b?.status || "").toUpperCase())
  ).length;

export default function useActiveBookingCount(role, enabled = true) {
  const [count, setCount] = useState(0);
  const isHost = String(role || "guest").toLowerCase() === "host";

  useEffect(() => {
    if (!enabled) return undefined;

    let isMounted = true;
    let appState = AppState.currentState || "active";

    const fetchCount = async () => {
      if (Platform.OS !== "web" && appState !== "active") return;
      try {
        const loggedIn = await authService.hasLocalSession();
        if (!loggedIn) {
          if (isMounted) setCount(0);
          return;
        }
        const result = isHost
          ? await bookingService.fetchHostBookings({})
          : await bookingService.fetchGuestBookings({}, { silent: true });
        if (isMounted && result?.success) setCount(countActiveBookings(result.bookings));
      } catch (_error) {
        // Keep the last known count when the background refresh fails.
      }
    };

    fetchCount();
    const interval = setInterval(fetchCount, 60000);
    const subscription = AppState.addEventListener("change", (nextState) => {
      appState = nextState;
      if (nextState === "active") fetchCount();
    });

    return () => {
      isMounted = false;
      clearInterval(interval);
      subscription?.remove();
    };
  }, [enabled, isHost]);

  return count;
}
