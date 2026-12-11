import { focusManager, QueryClient } from "@tanstack/react-query";
import { AppState, Platform } from "react-native";

// React Query only listens to window focus on web; on native, coming back to the app counts as focus.
if (Platform.OS !== "web") {
  focusManager.setEventListener((handleFocus) => {
    const subscription = AppState.addEventListener("change", (state) => {
      handleFocus(state === "active");
    });
    return () => subscription.remove();
  });
}

/**
 * Global Query Client for TanStack Query
 * Configured with optimized defaults for a premium mobile experience
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 5 minutes stale time (don't refetch too often)
      staleTime: 1000 * 60 * 5,
      // Cache for 24 hours (for persistence)
      gcTime: 1000 * 60 * 60 * 24,
      retry: false,
      networkMode: "always",
      refetchOnReconnect: true,
      // Refetch on focus (screen visit)
      refetchOnWindowFocus: true,
      // Smooth loading transition
      placeholderData: (prev) => prev,
    },
  },
});
