import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import {
  COOKIE_CONSENT_EVENT,
  getWebCookieConsent,
  setWebCookieConsent,
} from "../../hooks/useWebsiteAnalytics";

/**
 * Web/PWA Cookie & Analytics Consent Banner.
 * Equally prominent Accept and Reject choices; blocks non-essential analytics until accepted.
 */
export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;

    const syncVisibility = () => {
      const choice = getWebCookieConsent();
      setVisible(choice !== "accepted" && choice !== "rejected");
    };

    syncVisibility();
    window.addEventListener(COOKIE_CONSENT_EVENT, syncVisibility);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, syncVisibility);
  }, []);

  if (Platform.OS !== "web" || !visible) return null;

  return (
    <View style={styles.wrapper} accessibilityRole="region" accessibilityLabel="Cookie consent banner">
      <View style={styles.card}>
        <Text style={styles.title}>Cookies &amp; Analytics</Text>
        <Text style={styles.body}>
          LUNEST uses essential storage to keep you signed in and optional analytics to improve the web app.{" "}
          <Text
            style={styles.link}
            onPress={() => WebBrowser.openBrowserAsync("https://www.lunest.app/cookie-policy")}
          >
            Cookie Policy
          </Text>
        </Text>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reject optional cookies"
            style={[styles.btn, styles.rejectBtn]}
            onPress={() => setWebCookieConsent("rejected")}
          >
            <Text style={styles.rejectText}>Reject</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Accept optional cookies"
            style={[styles.btn, styles.acceptBtn]}
            onPress={() => setWebCookieConsent("accepted")}
          >
            <Text style={styles.acceptText}>Accept</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "fixed",
    left: 16,
    right: 16,
    bottom: 84,
    zIndex: 1100,
    alignItems: "center",
    pointerEvents: "box-none",
  },
  card: {
    width: "100%",
    maxWidth: 460,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.12)",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 12,
    gap: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  body: {
    fontSize: 13,
    lineHeight: 19,
    color: "#475569",
  },
  link: {
    color: "#192DFF",
    fontWeight: "600",
    textDecorationLine: "underline",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 2,
  },
  btn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  },
  rejectBtn: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  acceptBtn: {
    backgroundColor: "#192DFF",
  },
  rejectText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  acceptText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
  },
});
