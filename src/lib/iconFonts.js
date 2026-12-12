import { Platform } from "react-native";
import * as Font from "expo-font";
import { Asset } from "expo-asset";
import * as FileSystem from "expo-file-system/legacy";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";

// Icon fonts used across the app. In Expo Go these are downloaded from Metro
// at runtime, and every <Ionicons> that mounts before the font is ready starts
// its own download. On Android those downloads all write the same cache file
// (ExponentAsset-<hash>.ttf) at once and truncate each other, leaving it empty:
// "Font file for ionicons is empty" on every icon, and the broken file is
// reused on later launches. So we fetch each font ourselves, once, into our own
// file, check it is not empty, and register that file. Icons then find the
// font already loaded and never download it themselves.
const ICON_FONTS = { ...Ionicons.font, ...MaterialIcons.font };

const allLoaded = () => Object.keys(ICON_FONTS).every((name) => Font.isLoaded(name));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MIN_FONT_BYTES = 1024;

async function fileSize(uri) {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists ? info.size || 0 : 0;
  } catch {
    return 0;
  }
}

/** The remote URL of a font that must be downloaded (Expo Go / dev), else null. */
function remoteFontUrl(moduleId) {
  if (Platform.OS === "web" || !FileSystem.cacheDirectory) return null;
  const asset = Asset.fromModule(moduleId);
  return /^https?:/i.test(asset.uri || "") ? asset : null;
}

/** A local file:// URI holding the font, downloaded and checked if needed. */
async function downloadFontFile(name, asset) {
  const remote = asset.uri;
  const target = `${FileSystem.cacheDirectory}lunest-font-${name}-${asset.hash || "x"}.ttf`;
  if ((await fileSize(target)) >= MIN_FONT_BYTES) return target;

  await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => {});
  // Expo Go's per-app cache folder can be missing (e.g. after the cache was
  // cleared): downloadAsync won't create it.
  await FileSystem.makeDirectoryAsync(FileSystem.cacheDirectory, { intermediates: true }).catch(() => {});
  const result = await FileSystem.downloadAsync(remote, target);
  if (result?.status && result.status >= 400) throw new Error(`Font ${name} download failed (${result.status})`);
  if ((await fileSize(target)) < MIN_FONT_BYTES) {
    await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => {});
    throw new Error(`Font ${name} downloaded empty`);
  }
  return target;
}

// expo-font shares one in-flight load per font name, so registering this
// asset-like source first makes every icon wait on our safe download instead
// of starting its own.
function safeFontSource(name, moduleId) {
  const asset = remoteFontUrl(moduleId);
  if (!asset) return moduleId;
  return {
    downloaded: false,
    localUri: null,
    async downloadAsync() {
      try {
        this.localUri = await downloadFontFile(name, asset);
      } catch (error) {
        // Our checked download failed: fall back to expo-asset's own download
        // rather than failing every icon on screen.
        console.warn(`[iconFonts] ${name}: falling back to standard download:`, error?.message);
        await asset.downloadAsync();
        this.localUri = asset.localUri;
      }
      this.downloaded = !!this.localUri;
    },
  };
}

async function loadOnce() {
  const pending = Object.entries(ICON_FONTS).filter(([name]) => !Font.isLoaded(name));
  await Promise.all(pending.map(([name, moduleId]) => Font.loadAsync({ [name]: safeFontSource(name, moduleId) })));
}

let loading = null;

/** Load the icon fonts, retrying with backoff. Never rejects; resolves true when loaded. */
export function preloadIconFonts({ attempts = 5 } = {}) {
  if (allLoaded()) return Promise.resolve(true);
  if (loading) return loading;
  loading = (async () => {
    for (let i = 0; i < attempts; i++) {
      try {
        await loadOnce();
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
