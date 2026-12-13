import { useSyncExternalStore } from "react";

/**
 * Listings found to be gone (deleted, unlisted, paused) during this session.
 * Every card hides itself the moment its id lands here, so a stale cached list
 * never shows a dead listing and nothing has to refetch.
 */
const removed = new Set();
const listeners = new Set();

export function markListingRemoved(id) {
  const key = String(id || "");
  if (!key || removed.has(key)) return;
  removed.add(key);
  listeners.forEach((fn) => fn());
}

export const isListingRemoved = (id) => removed.has(String(id || ""));

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useListingRemoved(id) {
  const key = String(id || "");
  return useSyncExternalStore(subscribe, () => removed.has(key), () => false);
}

/** Wrap a listing card so it renders nothing once its listing is known to be gone. */
export function hideIfRemoved(Card) {
  function RemovableCard(props) {
    const gone = useListingRemoved(props.id);
    return gone ? null : <Card {...props} />;
  }
  RemovableCard.displayName = `HideIfRemoved(${Card.displayName || Card.name || "Card"})`;
  return RemovableCard;
}
