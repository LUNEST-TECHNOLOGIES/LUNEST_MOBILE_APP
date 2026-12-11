import * as Font from "expo-font";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";

// Icon fonts used across the app. In Expo Go these are downloaded from Metro
// at runtime; every <Ionicons> that mounts before the font is ready starts its
// own download and, if that fails, throws an uncaught "ExpoAsset.downloadAsync
// has been rejected" and stays blank. Loading the font once at startup — with
// retries — means icons find it already loaded and never fetch it themselves.
const ICON_FONTS = { ...Ionicons.font, ...MaterialIcons.font };

const allLoaded = () => Object.keys(ICON_FONTS).every((name) => Font.isLoaded(name));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let loading = null;

/** Load the icon fonts, retrying with backoff. Never rejects; resolves true when loaded. */
export function preloadIconFonts({ attempts = 5 } = {}) {
  if (allLoaded()) return Promise.resolve(true);
  if (loading) return loading;
  loading = (async () => {
    for (let i = 0; i < attempts; i++) {
      try {
        await Font.loadAsync(ICON_FONTS);
        return true;
      } catch (error) {
        if (i === attempts - 1) {
          console.warn("[iconFonts] Icon font failed to load:", error?.message);
          return false;
        }
        await sleep(Math.min(4000, 500 * 2 ** i));
      }
    }
    return false;
  })().finally(() => {
    loading = null;
  });
  return loading;
}

/** Wait for the icon fonts, but never longer than `ms` (startup must not hang). */
export const waitForIconFonts = (ms = 2500) =>
  Promise.race([preloadIconFonts(), sleep(ms).then(() => allLoaded())]);
