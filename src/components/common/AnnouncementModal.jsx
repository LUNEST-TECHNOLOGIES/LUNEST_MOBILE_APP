import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image as ExpoImage } from "expo-image";
import { useRouter, useSegments } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import apiClient from "../../services/apiClient";
import { useUserMode } from "../../context";
import { trackEvent, trackError } from "../../services/appEvents";

/**
 * In-app announcements made in the Admin console (Announcements menu).
 * Shown as a full-screen card on Home only (guest or host), on iOS, Android and web/PWA.
 *  - "Once per person": remembered per announcement + revision, so an edited live announcement shows again.
 *  - "Every app open": once per app session.
 * Checked on start-up and whenever the app returns to the foreground (live edits / stops apply then).
 */

const SEEN_KEY = "lunest_announcements_seen_v1";
const RECHECK_MS = 5 * 60_000;
const NAVY = "#010135";
const shownThisSession = new Set();

const platformName = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";

async function readSeen() {
  try {
    const raw = await AsyncStorage.getItem(SEEN_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function markSeen(a) {
  const seen = await readSeen();
  seen[a.id] = a.revision || 1;
  // Keep the store small: only the 50 most recent ids.
  const ids = Object.keys(seen);
  if (ids.length > 50) ids.slice(0, ids.length - 50).forEach((id) => delete seen[id]);
  try { await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* ignore */ }
}

export default function AnnouncementModal() {
  const router = useRouter();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { mode } = useUserMode();
  const [current, setCurrent] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const lastCheck = useRef(0);
  const checking = useRef(false);

  // Home of either side: (tabs)/index or (host-tabs)/index.
  const group = segments[0];
  const onHome = (group === "(tabs)" || group === "(host-tabs)") && (!segments[1] || segments[1] === "index");

  const check = useCallback(async (force = false) => {
    if (checking.current) return;
    if (!force && Date.now() - lastCheck.current < RECHECK_MS) return;
    checking.current = true;
    lastCheck.current = Date.now();
    try {
      const res = await apiClient.get("/v1/announcements/active", {
        params: { platform: platformName, audience: mode === "HOST" ? "HOST" : "GUEST" },
        silent: true,
      });
      const list = res?.body ?? res?.data?.body ?? [];
      trackEvent("announcements_checked", { live: Array.isArray(list) ? list.length : -1, onHome });
      if (!Array.isArray(list) || !list.length) return;
      const seen = await readSeen();
      const next = list.find((a) => {
        if (!a?.id || !a.title) return false;
        if (a.frequency === "EVERY_OPEN") return !shownThisSession.has(`${a.id}:${a.revision}`);
        return (seen[a.id] || 0) < (a.revision || 1);
      });
      if (next) setCurrent((c) => c ?? next);
      else trackEvent("announcement_already_seen", { ids: list.map((x) => `${x.id}:${x.revision}`).slice(0, 5) });
    } catch (error) {
      trackError("announcements_check_failed", error);
      // Offline or server busy: try again next time.
    } finally {
      checking.current = false;
    }
  }, [mode, onHome]);

  // Dev only: global.__lunestPreviewAnnouncement({...}) shows a card anywhere, to check its look.
  useEffect(() => {
    if (!__DEV__) return undefined;
    globalThis.__lunestPreviewAnnouncement = (a) => { setPreviewing(true); setCurrent({ id: "preview", revision: 1, frequency: "EVERY_OPEN", ...a }); };
    return () => { delete globalThis.__lunestPreviewAnnouncement; };
  }, []);

  useEffect(() => {
    if (!onHome) return undefined;
    const t = setTimeout(() => void check(), 1500); // let Home paint first
    return () => clearTimeout(t);
  }, [onHome, check]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void check(true);
    });
    return () => sub.remove();
  }, [check]);

  // Log when a card is actually on screen
  const shownId = current && (onHome || previewing) ? `${current.id}:${current.revision}` : null;
  useEffect(() => {
    if (!shownId || shownId.startsWith("preview")) return;
    trackEvent("announcement_shown", { id: shownId });
  }, [shownId]);

  const close = useCallback(() => {
    if (!current) return;
    if (current.id !== "preview") trackEvent("announcement_closed", { id: `${current.id}:${current.revision}` });
    shownThisSession.add(`${current.id}:${current.revision}`);
    if (current.frequency !== "EVERY_OPEN") void markSeen(current);
    setPreviewing(false);
    setCurrent(null);
  }, [current]);

  const openCta = useCallback(() => {
    const url = current?.ctaUrl;
    if (current && current.id !== "preview") trackEvent("announcement_button", { id: `${current.id}:${current.revision}`, url });
    close();
    // "/" is Home, where the card already shows: closing it is enough
    if (!url || url === "/") return;
    setTimeout(() => {
      if (url.startsWith("/")) router.push(url);
      else if (/^https:\/\//i.test(url)) Linking.openURL(url).catch(() => {});
    }, 250);
  }, [current, close, router]);

  if (!current || (!onHome && !previewing)) return null;
  const a = current;
  const textColor = a.textColor || NAVY;
  const isImageBg = a.backgroundType === "image" && !!a.backgroundImageUrl;
  const sheetTop = Platform.OS === "web" ? Math.max(insets.top, 16) + 8 : insets.top + 12;
  const maxW = Math.min(width, 560);
  const imageMaxH = Math.min(height * 0.42, 420);

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { marginTop: sheetTop, width: maxW, backgroundColor: isImageBg ? "#000" : (a.backgroundColor || "#E0E9FF") },
          ]}
        >
          {isImageBg ? (
            <ExpoImage source={{ uri: a.backgroundImageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          ) : null}

          <View style={styles.closeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close announcement"
              hitSlop={12}
              onPress={close}
              style={[styles.closeButton, { backgroundColor: textColor }]}
            >
              <Ionicons name="close" size={20} color={isImageBg ? "#FFFFFF" : (a.backgroundColor || "#FFFFFF")} />
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 18 }]}
            showsVerticalScrollIndicator={false}
          >
            <Text accessibilityRole="header" style={[styles.title, { color: textColor }]}>{a.title}</Text>
            {a.body ? <Text style={[styles.body, { color: textColor }]}>{a.body}</Text> : null}

            <View style={styles.imageArea}>
              {a.imageUrl ? (
                <ExpoImage
                  source={{ uri: a.imageUrl }}
                  style={{ width: "100%", height: imageMaxH, borderRadius: 16 }}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                  transition={150}
                  accessibilityIgnoresInvertColors
                />
              ) : null}
            </View>

            {a.ctaLabel ? (
              <Pressable
                accessibilityRole="button"
                onPress={openCta}
                style={[styles.cta, { backgroundColor: a.buttonColor || NAVY }]}
              >
                <Text style={[styles.ctaText, { color: a.buttonTextColor || "#FFFFFF" }]}>{a.ctaLabel}</Text>
              </Pressable>
            ) : null}
            <View style={[styles.grabber, { backgroundColor: textColor }]} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    backgroundColor: "rgba(1,1,53,0.35)",
  },
  sheet: {
    flex: 1,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: "hidden",
  },
  closeRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingTop: 20,
    paddingHorizontal: 20,
    zIndex: 2,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  body: {
    fontSize: 17,
    lineHeight: 25,
    marginTop: 16,
    opacity: 0.92,
  },
  imageArea: {
    flexGrow: 1,
    justifyContent: "center",
    marginVertical: 24,
  },
  cta: {
    height: 54,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: {
    fontSize: 17,
    fontWeight: "700",
  },
  grabber: {
    alignSelf: "center",
    width: 72,
    height: 5,
    borderRadius: 3,
    marginTop: 22,
    opacity: 0.35,
  },
});
