/**
 * Full-screen lock shown while the account is scheduled for deletion (7-day window).
 * The user can only cancel the request or sign out. The backend enforces the same lock.
 */
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getDeletionLock, setDeletionLock, subscribeDeletionLock } from "../../lib/deletionLock";
import { queryClient } from "../../lib/queryClient";
import apiClient from "../../services/apiClient";
import authService from "../../services/authService";
import toastService from "../../services/toastService";

const longDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};

async function fetchStatus() {
  if (!(await authService.hasLocalSession())) return null;
  const res = await apiClient.get("/v1/users/account-deletion/eligibility", { silent: true });
  return res?.body || null;
}

export default function DeletionLockGate() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [lock, setLock] = useState(getDeletionLock);
  const [busy, setBusy] = useState(null); // "cancel" | "logout" | null
  const [error, setError] = useState("");
  const checking = useRef(false);

  const refresh = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    try {
      const s = await fetchStatus();
      if (s?.status === "PENDING") {
        setDeletionLock({ deletionRequestedAt: s.deletionRequestedAt, scheduledFor: s.scheduledFor, requestId: s.requestId });
      } else if (s) {
        setDeletionLock(null);
      }
    } catch { /* keep the current state */ } finally {
      checking.current = false;
    }
  }, []);

  useEffect(() => subscribeDeletionLock(setLock), []);
  // Check on start and whenever the app comes back to the foreground.
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") void refresh(); });
    return () => sub.remove();
  }, [refresh]);
  // Fill in dates when the lock came from a 423 or the login response.
  useEffect(() => {
    if (lock && !lock.scheduledFor) void refresh();
  }, [lock, refresh]);

  if (!lock) return null;

  const cancelDeletion = async () => {
    if (busy) return;
    setBusy("cancel");
    setError("");
    try {
      const res = await apiClient.delete("/v1/users/request-account-deletion", { silent: true });
      if (res?.success === false) throw new Error(res?.message);
      setDeletionLock(null);
      queryClient.setQueryData(["userProfile"], (p) => (p ? { ...p, deletionRequestedAt: null } : p));
      void queryClient.invalidateQueries();
      toastService.showSuccess("Deletion cancelled. Your account is active again.");
    } catch (e) {
      setError(e?.message || "Couldn't cancel right now. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const logOut = async () => {
    if (busy) return;
    setBusy("logout");
    try {
      await authService.logout();
    } finally {
      setDeletionLock(null);
      setBusy(null);
      queryClient.clear();
      router.replace("/login");
    }
  };

  const requested = longDate(lock.deletionRequestedAt);
  const until = longDate(lock.scheduledFor);

  return (
    <Modal visible animationType="fade" onRequestClose={() => {}} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <View style={styles.iconWrap}>
            <Ionicons name="time-outline" size={40} color="#B70808" />
          </View>
          <Text accessibilityRole="header" style={styles.title}>Your account is scheduled for deletion</Text>
          {lock.requestId ? <Text style={styles.ref}>Request {lock.requestId}</Text> : null}

          <Text style={styles.text}>
            {requested ? `You asked to delete your LUNEST account on ${requested}. ` : "You asked to delete your LUNEST account. "}
            Your account is locked while the request is open.
          </Text>

          <View style={styles.card}>
            <Row icon="refresh-circle-outline" text={until ? `Changed your mind? You can cancel until ${until}.` : "Changed your mind? You can cancel within 7 days of your request."} />
            <Row icon="trash-outline" text="After that, we delete your profile, personal information and listings, and you lose access to LUNEST." />
            <Row icon="document-lock-outline" text="Some booking, payment and legal records are kept where the law requires. They're restricted and not used as an active profile." />
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>

        <Pressable
          accessibilityRole="button"
          disabled={!!busy}
          onPress={cancelDeletion}
          style={[styles.primary, busy === "cancel" && { opacity: 0.85 }]}
        >
          {busy === "cancel" ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Cancel deletion</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={!!busy} onPress={logOut} style={styles.secondary}>
          {busy === "logout" ? <ActivityIndicator color="#010135" /> : <Text style={styles.secondaryText}>Log out</Text>}
        </Pressable>
      </View>
    </Modal>
  );
}

function Row({ icon, text }) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={20} color="#010135" style={{ marginTop: 1 }} />
      <Text style={styles.rowText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF", paddingHorizontal: 24 },
  body: { alignItems: "center", paddingBottom: 24, maxWidth: 480, width: "100%", alignSelf: "center" },
  iconWrap: { width: 76, height: 76, borderRadius: 38, backgroundColor: "#FDEAEA", alignItems: "center", justifyContent: "center", marginBottom: 20 },
  title: { fontSize: 22, fontWeight: "700", color: "#010135", textAlign: "center" },
  ref: { marginTop: 6, fontSize: 13, color: "#64748B", fontVariant: ["tabular-nums"] },
  text: { marginTop: 16, fontSize: 15, lineHeight: 22, color: "#334155", textAlign: "center" },
  card: { marginTop: 22, width: "100%", backgroundColor: "#F6F7FB", borderRadius: 16, padding: 16, gap: 14 },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  rowText: { flex: 1, fontSize: 14, lineHeight: 20, color: "#334155" },
  error: { marginTop: 16, color: "#B70808", fontSize: 14, textAlign: "center" },
  primary: { height: 52, borderRadius: 26, backgroundColor: "#010135", alignItems: "center", justifyContent: "center", maxWidth: 480, width: "100%", alignSelf: "center" },
  primaryText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
  secondary: { height: 48, alignItems: "center", justifyContent: "center", marginTop: 6 },
  secondaryText: { color: "#010135", fontSize: 16, fontWeight: "600" },
});
