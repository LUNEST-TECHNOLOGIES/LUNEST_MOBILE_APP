import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import authService from "../services/authService";
import messageService from "../services/messageService";

const unreadFor = (conversation, roleKey) => {
  if (typeof conversation?.unread === "number") return conversation.unread;
  return Number(conversation?.unreadCount?.[roleKey]) || 0;
};

export default function useUnreadMessageCount(role, enabled = true) {
  const [count, setCount] = useState(0);
  const roleKey = String(role || "guest").toLowerCase();

  useEffect(() => {
    if (!enabled) return undefined;

    let isMounted = true;
    let appState = AppState.currentState || "active";

    const fetchUnread = async () => {
      if (Platform.OS !== "web" && appState !== "active") return;

      try {
        const loggedIn = await authService.hasLocalSession();
        if (!loggedIn) {
          if (isMounted) setCount(0);
          return;
        }

        const conversations = await messageService.getConversations({ silent: true });
        if (isMounted && Array.isArray(conversations)) {
          setCount(
            conversations.reduce(
              (total, conversation) => total + unreadFor(conversation, roleKey),
              0,
            ),
          );
        }
      } catch (_error) {
        // Keep the last known count when the background refresh fails.
      }
    };

    fetchUnread();
    const interval = setInterval(fetchUnread, 20000);
    const subscription = AppState.addEventListener("change", (nextState) => {
      appState = nextState;
      if (nextState === "active") fetchUnread();
    });

    return () => {
      isMounted = false;
      clearInterval(interval);
      subscription?.remove();
    };
  }, [enabled, roleKey]);

  return count;
}
