import { useCallback, useEffect, useRef, useState } from "react";
import { trackEvent, flush as flushAppEvents } from "../../services/appEvents";
import {
  ActivityIndicator,
  AppState,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { usePathname } from "expo-router";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";

/**
 * Over-the-air updates, on every platform:
 *  - iOS / Android release builds: EAS Update (expo-updates) downloads the new JS quietly,
 *    then this modal offers "Restart now". "Not now" applies it on the next launch anyway.
 *  - Web / installed PWA: the service worker installs the new release, app/+html.jsx raises
 *    `lunest-update-ready`, and the same modal offers the reload.
 *  - Expo Go and dev builds have no OTA, so nothing shows there.
 * Never offered mid-payment, mid-upload or mid-verification (see BUSY_ROUTES); it waits until
 * the user leaves that screen.
 *
 * Look: Liquid Glass on iOS 26+ (blur material on older iOS), a Material 3 dialog on Android,
 * frosted glass on web.
 */

const NAVY = "#010135";
const CHECK_EVERY_MS = 30 * 60_000;
const BUSY_ROUTES = /(pay|payment|checkout|wallet|withdraw|create-listing|edit-listing|verify|kyc|identity|booking-summary|select-booking)/i;

let updatesModule;
const loadUpdates = () => {
  if (Platform.OS === "web") return null;
  if (updatesModule !== undefined) return updatesModule;
  try {
    updatesModule = require("expo-updates");
  } catch {
    updatesModule = null;
  }
  return updatesModule;
};

let glassModule;
const loadGlass = () => {
  if (Platform.OS !== "ios") return null;
  if (glassModule !== undefined) return glassModule;
  try {
    const glass = require("expo-glass-effect");
    glassModule = glass.isLiquidGlassAvailable?.() ? glass : null;
  } catch {
    glassModule = null;
  }
  return glassModule;
};

export default function AppUpdatePrompt() {
  const pathname = usePathname() || "";
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const dismissedAt = useRef(0);
  const lastCheck = useRef(0);
  const checking = useRef(false);
  const onBusyRoute = BUSY_ROUTES.test(pathname);

  // Dev only: global.__lunestPreviewUpdatePrompt() opens the modal to check its look (no OTA in dev).
  useEffect(() => {
    if (!__DEV__) return undefined;
    global.__lunestPreviewUpdatePrompt = () => { dismissedAt.current = 0; setBusy(false); setReady(true); setVisible(true); };
    return () => { delete global.__lunestPreviewUpdatePrompt; };
  }, []);

  // Web: the service worker announces a new release.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return undefined;
    window.__lunestUpdatePromptMounted = true;
    const onReady = () => setReady(true);
    if (window.__lunestApplyUpdate) onReady();
    window.addEventListener("lunest-update-ready", onReady);
    return () => {
      window.__lunestUpdatePromptMounted = false;
      window.removeEventListener("lunest-update-ready", onReady);
    };
  }, []);

  // Native: expo-updates may already have downloaded the update during its own launch check.
  useEffect(() => {
    const Updates = loadUpdates();
    if (!Updates?.isEnabled || !Updates.addUpdatesStateChangeListener) return undefined;
    if (Updates.latestContext?.isUpdatePending) setReady(true);
    const sub = Updates.addUpdatesStateChangeListener((event) => {
      if (event?.context?.isUpdatePending) setReady(true);
    });
    return () => sub?.remove?.();
  }, []);

  const check = useCallback(async () => {
    const Updates = loadUpdates();
    if (!Updates?.isEnabled || checking.current) return;
    if (Date.now() - lastCheck.current < CHECK_EVERY_MS) return;
    checking.current = true;
    lastCheck.current = Date.now();
    try {
      const available = await Updates.checkForUpdateAsync();
      if (available.isAvailable) {
        const fetched = await Updates.fetchUpdateAsync();
        if (fetched.isNew) setReady(true);
      }
    } catch {
      // Offline or the server is busy: the installed version keeps working; try again later.
    } finally {
      checking.current = false;
    }
  }, []);

  // Check a few seconds after start-up and whenever the app comes back to the foreground.
  useEffect(() => {
    const first = setTimeout(() => void check(), 5000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      lastCheck.current = 0;
      dismissedAt.current = 0; // "Not now" lasts until the app is reopened
      void check();
      if (Platform.OS === "web") {
        navigator.serviceWorker?.getRegistration?.().then((r) => r?.update?.()).catch(() => {});
      }
    });
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [check]);

  // Show when an update is ready, not dismissed, and the user isn't mid-payment/upload.
  useEffect(() => {
    if (ready && !dismissedAt.current && !onBusyRoute) {
      setVisible(true);
      trackEvent("update_prompt_shown");
    }
    if (onBusyRoute && !busy) setVisible(false);
  }, [ready, onBusyRoute, busy]);

  const later = () => {
    if (busy) return;
    dismissedAt.current = Date.now();
    setVisible(false);
    trackEvent("update_later");
  };

  const restart = () => {
    if (busy) return;
    setBusy(true);
    trackEvent("update_restart");
    void flushAppEvents();
    // Show "Updating LUNEST…" for a moment so it reads as a restart, not a flicker.
    setTimeout(() => {
      if (Platform.OS === "web") {
        if (typeof window.__lunestApplyUpdate === "function") window.__lunestApplyUpdate();
        else window.location.reload();
        return;
      }
      const Updates = loadUpdates();
      if (!Updates?.isEnabled) {
        // Expo Go / dev (only reached through the dev preview): there is no update to apply and
        // Expo Go ignores reload requests, so the preview just closes.
        setTimeout(() => { setBusy(false); setReady(false); setVisible(false); }, 900);
        return;
      }
      Promise.resolve(Updates.reloadAsync()).catch(() => setBusy(false));
    }, 700);
  };

  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={later}>
      <View style={styles.backdrop}>
        <UpdateCard busy={busy} onRestart={restart} onLater={later} />
      </View>
    </Modal>
  );
}

export function UpdateCard({ busy, onRestart, onLater }) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width - 56, 320);

  // Same centred layout everywhere: glass on iOS/web, a solid card on Android.
  const content = (
    <View style={styles.glassInner}>
      <View style={styles.iconBubble}>
        {busy ? <ActivityIndicator color={NAVY} /> : <Ionicons name="arrow-down-circle" size={30} color={NAVY} />}
      </View>
      <Text accessibilityRole="header" style={styles.glassTitle}>{busy ? "Updating LUNEST…" : "Update ready"}</Text>
      <Text style={styles.glassBody}>
        {busy
          ? "This takes a moment. LUNEST opens again by itself."
          : "A new version of LUNEST is ready. Restart to get the latest improvements."}
      </Text>
      {!busy && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Restart to update"
            onPress={onRestart}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryLabel}>Restart now</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onLater} style={styles.secondaryButton}>
            <Text style={styles.secondaryLabel}>Not now</Text>
          </Pressable>
        </>
      )}
    </View>
  );

  if (Platform.OS === "android") {
    return (
      <View accessibilityViewIsModal accessibilityRole="alert" style={[styles.glassCard, styles.androidCard, { width: cardWidth }]}>
        {content}
      </View>
    );
  }

  const glass = loadGlass();
  if (glass?.GlassView) {
    const { GlassView } = glass;
    // The glass is a background layer: children inside a native GlassView don't receive taps
    // in this setup, so the buttons sit on top of it as siblings.
    return (
      <View accessibilityViewIsModal style={[styles.glassCard, { width: cardWidth }]}>
        <GlassView pointerEvents="none" glassEffectStyle="regular" tintColor="rgba(255,255,255,0.35)" style={StyleSheet.absoluteFill} />
        {content}
      </View>
    );
  }
  return (
    <View accessibilityViewIsModal style={[styles.glassCard, styles.glassFallbackShadow, { width: cardWidth }]}>
      <BlurView
        intensity={Platform.OS === "web" ? 40 : 80}
        tint={Platform.OS === "ios" ? "systemThickMaterialLight" : "light"}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glassTint]} />
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: Platform.OS === "android" ? "rgba(0,0,0,0.32)" : "rgba(1,1,53,0.28)",
  },
  // ---- iOS / web glass ----
  glassCard: {
    borderRadius: 30,
    overflow: "hidden",
  },
  glassFallbackShadow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.7)",
    ...Platform.select({
      web: { boxShadow: "0 24px 60px rgba(1,1,53,0.25)" },
      default: { shadowColor: NAVY, shadowOpacity: 0.22, shadowRadius: 30, shadowOffset: { width: 0, height: 16 } },
    }),
  },
  glassTint: {
    backgroundColor: Platform.OS === "web" ? "rgba(255,255,255,0.8)" : "rgba(255,255,255,0.55)",
    ...Platform.select({ web: { backdropFilter: "blur(28px) saturate(180%)", WebkitBackdropFilter: "blur(28px) saturate(180%)" }, default: {} }),
  },
  glassInner: {
    paddingTop: 24,
    paddingBottom: 14,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  iconBubble: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(224,233,255,0.9)",
    marginBottom: 12,
  },
  glassTitle: { fontSize: 19, lineHeight: 24, fontWeight: "700", color: NAVY, textAlign: "center" },
  glassBody: { fontSize: 14, lineHeight: 20, color: "#3F4060", textAlign: "center", marginTop: 6, marginBottom: 18 },
  primaryButton: {
    alignSelf: "stretch",
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryLabel: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  secondaryButton: { alignSelf: "stretch", minHeight: 46, alignItems: "center", justifyContent: "center", marginTop: 4 },
  secondaryLabel: { color: NAVY, fontSize: 15, fontWeight: "600" },
  // ---- Android: solid card, same layout as iOS ----
  androidCard: { backgroundColor: "#FFFFFF", elevation: 12 },
});
