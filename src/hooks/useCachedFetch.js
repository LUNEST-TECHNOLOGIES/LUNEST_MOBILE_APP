/**
 * useCachedFetch — stale-while-revalidate hook for React Native screens
 *
 * Usage:
 *   const { data, loading, refreshing, onRefresh } = useCachedFetch(
 *     'home:exploreListings',       // unique cache key
 *     fetchExploreListingsFromAPI,   // async () => data
 *     { revalidateOnFocus: true, staleTTL: 60_000 }
 *   );
 *
 * Behaviour:
 *  • First load  → loading = true, data = null (show skeleton)
 *  • Subsequent navigations back → data shown instantly from cache,
 *    background refresh happens silently (no spinner)
 *  • Pull-to-refresh → refreshing = true (normal RefreshControl UX)
 *  • staleTTL (default 60s) — if cache is younger than this, skip
 *    background refetch on focus entirely (saves bandwidth)
 */

import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

// In-memory cache shared across all hook instances
const _cache = {};
let cacheGeneration = 0;

/**
 * @param {string}   key       Unique identifier for this data set
 * @param {Function} fetcher   Async function that returns the data
 * @param {object}   opts
 * @param {boolean}  opts.revalidateOnFocus  Re-fetch when screen regains focus (default true)
 * @param {number}   opts.staleTTL           Milliseconds before cache is considered stale (default 60 000)
 * @param {boolean}  opts.enabled            Set to false to disable auto-fetching (default true)
 */
export default function useCachedFetch(key, fetcher, opts = {}) {
  const {
    revalidateOnFocus = true,
    staleTTL = 60_000,
    enabled = true,
  } = opts;

  const cached = _cache[key];
  const [data, setData] = useState(cached?.data ?? null);
  const [loading, setLoading] = useState(enabled && !cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const mountedRef = useRef(true);
  const requestRef = useRef(null);
  const requestIdRef = useRef(0);

  // Keep fetcher ref up-to-date so callers don't need to memoize
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Core fetch logic
  const execute = useCallback(
    async ({ isRefresh = false, force = false } = {}) => {
      if (!enabled) {
        if (mountedRef.current) { setLoading(false); setRefreshing(false); }
        return;
      }
      if (requestRef.current && !force && !isRefresh) return requestRef.current;

      const now = Date.now();
      const entry = _cache[key];

      // If cache is fresh and this is just a focus revalidation, skip
      if (!force && !isRefresh && entry?.timestamp && now - entry.timestamp < staleTTL) {
        // Data is still fresh — no network call needed
        return;
      }

      // On the very first load (no cached data), show loading skeleton
      if (!entry && !isRefresh) setLoading(true);

      const generation = cacheGeneration;
      const requestId = ++requestIdRef.current;
      const task = (async () => {
        try {
          const result = await fetcherRef.current();
          if (!mountedRef.current || generation !== cacheGeneration || requestId !== requestIdRef.current) return;
          _cache[key] = { data: result, timestamp: Date.now() };
          setData(result);
          setError(null);
        } catch (err) {
          if (!mountedRef.current || generation !== cacheGeneration || requestId !== requestIdRef.current) return;
          setError(err);
        } finally {
          if (requestId === requestIdRef.current) {
            requestRef.current = null;
            if (mountedRef.current) {
              setLoading(false);
              setRefreshing(false);
            }
          }
        }
      })();
      requestRef.current = task;
      return task;
    },
    [key, staleTTL, enabled],
  );

  // Reset state when a caller changes keys; old requests cannot overwrite it.
  useEffect(() => {
    requestIdRef.current += 1;
    requestRef.current = null;
    const entry = _cache[key];
    setData(entry?.data ?? null);
    setError(null);
    setLoading(enabled && !entry);
    setRefreshing(false);
  }, [key, enabled]);

  // Initial fetch on mount
  useEffect(() => {
    const task = Promise.resolve().then(execute);
    return () => task.catch(() => {});
  }, [execute]);

  // Expo SDK 58 uses Expo Router's focus hook so NativeTabs routes subscribe to
  // the router's navigation state instead of the legacy React Navigation tree.
  useFocusEffect(
    useCallback(() => {
      if (revalidateOnFocus) execute();
    }, [execute, revalidateOnFocus]),
  );

  // Pull-to-refresh handler (for RefreshControl)
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await execute({ isRefresh: true, force: true });
  }, [execute]);

  // Manual re-fetch (e.g. after a mutation)
  const mutate = useCallback(
    (newData) => {
      if (newData !== undefined) {
        // Invalidate older requests before applying an optimistic update.
        requestIdRef.current += 1;
        requestRef.current = null;
        _cache[key] = { data: newData, timestamp: Date.now() };
        setLoading(false);
        setRefreshing(false);
        setData(newData);
      } else {
        // Trigger a fresh fetch
        execute({ force: true });
      }
    },
    [key, execute],
  );

  // Invalidate cache without refetching (useful for cross-screen coordination)
  const invalidate = useCallback(() => {
    if (_cache[key]) {
      _cache[key].timestamp = 0; // mark as stale
    }
  }, [key]);

  return {
    data,
    loading,       // true only on FIRST load (no cached data)
    refreshing,    // true during pull-to-refresh
    error,
    onRefresh,     // pass to RefreshControl
    refresh: onRefresh, // alias for convenience
    mutate,        // optimistic update or force refetch
    invalidate,    // mark cache stale for next focus
  };
}

/**
 * Utility to invalidate a specific cache key from outside a component.
 * Useful when Screen A modifies data that Screen B is caching.
 *
 * Example: bookmarkService.toggle() → invalidateCache('home:exploreListings')
 */
export function invalidateCache(key) {
  if (_cache[key]) {
    _cache[key].timestamp = 0;
  }
}

/**
 * Utility to clear all cached data.
 * Call on logout so the next user gets a fresh experience.
 */
export function clearAllCache() {
  cacheGeneration += 1;
  Object.keys(_cache).forEach((k) => delete _cache[k]);
}
