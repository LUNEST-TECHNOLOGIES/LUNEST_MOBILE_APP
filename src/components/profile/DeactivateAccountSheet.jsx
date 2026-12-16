/**
 * Deactivate account confirmation, shown as a bottom sheet over Login & Security.
 */
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccountStatus } from "../../context/AccountStatusContext";

export default function DeactivateAccountSheet({ visible, onClose, onDone }) {
  const insets = useSafeAreaInsets();
  const { deactivateAccount } = useAccountStatus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const close = () => { if (!busy) { setError(""); onClose?.(); } };

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await deactivateAccount?.();
      if (!result?.success) throw new Error(result?.message || "Couldn't deactivate your account. Try again.");
      onClose?.();
      onDone?.();
    } catch (e) {
      setError(e?.message || "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close" onPress={close} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
          <View style={styles.handle} />
          <View style={styles.iconWrap}>
            <Ionicons name="person-remove-outline" size={30} color="#B70808" />
          </View>
          <Text accessibilityRole="header" style={styles.title}>Deactivate your account?</Text>
          <Text style={styles.text}>
            Your listings are paused and you can&apos;t make or manage bookings until you reactivate. You can reactivate anytime from Login &amp; Security.
          </Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={busy} onPress={close} style={[styles.btn, styles.keep]}>
              <Text style={styles.keepText}>Keep active</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={confirm} style={[styles.btn, styles.danger, busy && { opacity: 0.7 }]}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.dangerText}>Deactivate</Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 12, alignItems: "center", width: "100%", maxWidth: 560, alignSelf: "center" },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#E2E8F0", marginBottom: 20 },
  iconWrap: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#FDEAEA", alignItems: "center", justifyContent: "center", marginBottom: 14 },
  title: { fontSize: 20, fontWeight: "700", color: "#010135", textAlign: "center", fontFamily: "Aeonik TRIAL" },
  text: { marginTop: 10, fontSize: 14, lineHeight: 21, color: "#475569", textAlign: "center", fontFamily: "Aeonik Pro" },
  error: { marginTop: 12, color: "#B70808", fontSize: 14, textAlign: "center" },
  actions: { flexDirection: "row", gap: 12, marginTop: 22, width: "100%" },
  btn: { flex: 1, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  keep: { backgroundColor: "#F1F5F9" },
  keepText: { fontSize: 15, fontWeight: "600", color: "#0F172A" },
  danger: { backgroundColor: "#B70808" },
  dangerText: { fontSize: 15, fontWeight: "600", color: "#fff" },
});
