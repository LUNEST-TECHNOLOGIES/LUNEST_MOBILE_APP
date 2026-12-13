import { AppState, Platform } from "react-native";
import { getClientInfo } from "../lib/clientInfo";

/**
 * Important app events, sent to the backend (Admin console → App Events).
 * Events are batched (every 10 s, at 20 events, or when the app goes to the background)
 * and never block or break the app. Never put passwords, PINs, codes or card numbers in details.
 *
 *   trackEvent("announcement_shown", { id, revision })
 *   trackError("payment_failed", error, { bookingRef })
 */

const FLUSH_MS = 10_000;
const MAX_QUEUE = 200;
const BATCH = 20;

let queue = [];
let timer = null;
let flushing = false;
let started = false;
// Unit tests: record nothing and send nothing
const disabled = typeof process !== "undefined" && !!process.env?.JEST_WORKER_ID;

const now = () => new Date().toISOString();

function schedule() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, FLUSH_MS);
}

export async function flush() {
  if (flushing || !queue.length) return;
  flushing = true;
  const batch = queue.slice(0, 50);
  try {
    const apiClient = require("./apiClient").default; // loaded on first send (keeps imports light)
    await apiClient.post("/v1/logs", { events: batch, deviceInfo: getClientInfo() }, { silent: true });
    queue = queue.slice(batch.length);
  } catch {
    // Offline or server busy: keep the events (bounded) and try later
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  } finally {
    flushing = false;
    if (queue.length) schedule();
  }
}

function push(level, message, details) {
  if (disabled) return;
  try {
    queue.push({ level, message: String(message).slice(0, 200), details: details || {}, timestamp: now() });
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    if (queue.length >= BATCH) void flush();
    else schedule();
  } catch {
    /* never throw from tracking */
  }
}

export const trackEvent = (name, details) => push("INFO", name, details);
export const trackWarning = (name, details) => push("WARN", name, details);
export const trackError = (name, error, details) =>
  push("ERROR", name, { ...(details || {}), error: String(error?.message || error || "").slice(0, 300) });

/** Call once at start-up: logs the app opening and sends pending events when it goes to the background. */
export function startAppEvents() {
  if (started) return;
  started = true;
  trackEvent("app_open", { route: Platform.OS === "web" && typeof location !== "undefined" ? location.pathname : undefined });
  AppState.addEventListener("change", (state) => {
    if (state === "active") trackEvent("app_foreground");
    if (state === "background" || state === "inactive") void flush();
  });
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.addEventListener("pagehide", () => void flush());
  }
}
