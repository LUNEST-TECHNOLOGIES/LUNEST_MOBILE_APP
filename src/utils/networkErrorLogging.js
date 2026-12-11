const NETWORK_FAILURE_PATTERN =
  /Network Unavailable|Network request failed|Network Error|Unable to connect|Failed to fetch|fetch failed|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|timed? ?out|Aborted|AbortError|You are currently offline/i;

const messageOf = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value instanceof Error) return `${value.name} ${value.message}`;
  if (typeof value === "object" && typeof value.message === "string") return value.message;
  return "";
};

export const isNetworkFailure = (...values) =>
  values.some((value) => NETWORK_FAILURE_PATTERN.test(messageOf(value)));

let installed = false;

// Connectivity failures are already surfaced by the OfflineBanner and each screen's empty/retry state,
// so they are logged as info instead of raising a red error overlay. Every other console.error is untouched.
export const installNetworkErrorLogging = () => {
  if (installed) return;
  installed = true;
  const originalError = console.error.bind(console);
  console.error = (...args) => {
    if (isNetworkFailure(...args)) {
      console.log("[network]", ...args.map(messageOf).filter(Boolean));
      return;
    }
    originalError(...args);
  };
};
