/**
 * Account deletion lock. While a deletion request is pending (7-day window) the backend
 * answers 423 ACCOUNT_DELETION_PENDING to everything except cancel/profile, and the app shows
 * a full-screen DeletionLockGate where the user can only cancel the request or sign out.
 */
let state = null; // { deletionRequestedAt?, scheduledFor?, requestId? } or null
const listeners = new Set();

export const getDeletionLock = () => state;

export function setDeletionLock(info) {
  const next = info ? { ...(state || {}), ...info } : null;
  if (!next && !state) return;
  state = next;
  listeners.forEach((fn) => { try { fn(state); } catch { /* ignore */ } });
}

export function subscribeDeletionLock(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const isDeletionLockError = (status, body) =>
  status === 423 && (body?.code === "ACCOUNT_DELETION_PENDING" || /scheduled for deletion/i.test(String(body?.message || "")));
