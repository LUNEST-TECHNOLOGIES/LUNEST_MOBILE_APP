import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import apiClient from "../../services/apiClient";
import toastService from "../../services/toastService";

const NAVY = "#010135";
const REASONS = [
  { id: "INACCURATE_INFO", label: "Wrong or misleading information", icon: "alert-circle-outline" },
  { id: "SCAM_OR_FRAUD", label: "Looks like a scam or fraud", icon: "warning-outline" },
  { id: "SAFETY_CONCERN", label: "Safety concern", icon: "shield-outline" },
  { id: "NOT_AVAILABLE", label: "Property isn't really available", icon: "home-outline" },
  { id: "OFFENSIVE_CONTENT", label: "Offensive photos or text", icon: "eye-off-outline" },
  { id: "COPYRIGHT", label: "Uses my photos or content (copyright)", icon: "document-text-outline" },
  { id: "OTHER", label: "Something else", icon: "ellipsis-horizontal-circle-outline" },
];

/** Bottom sheet to report a listing: pick a reason, add details, send. Works on web too. */
export default function ReportListingSheet({ visible, listingId, listingTitle, onClose }) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const reset = () => { setReason(null); setDetails(""); setError(""); setSending(false); };
  const close = () => { reset(); onClose?.(); };
  const canSend = !!reason && (reason !== "OTHER" || details.trim().length >= 5) && !sending;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setError("");
    try {
      const res = await apiClient.post(`/v1/listings/${listingId}/report`, { reason, details: details.trim() });
      toastService.show(res?.message || "Thanks for reporting. Our team will review this listing.", "success", 3500);
      close();
    } catch (e) {
      setSending(false);
      setError(e?.message || "We couldn't send your report. Please try again.");
    }
  };

  const emailLegal = () => {
    const subject = encodeURIComponent(`DMCA / Content Report - ${listingTitle || "Listing"} (${listingId || ""})`);
    const body = encodeURIComponent(`Listing Title: ${listingTitle || ""}\nListing ID: ${listingId || ""}\nReason for report:\n`);
    Linking.openURL(`mailto:legal@lunest.app?subject=${subject}&body=${body}`).catch(() => {});
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close report" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>Report this listing</Text>
            <Pressable onPress={close} hitSlop={12} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={20} color={NAVY} />
            </Pressable>
          </View>
          <Text style={styles.sub}>Your report is private. The host won't see who sent it.</Text>

          <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {REASONS.map((r) => {
              const on = reason === r.id;
              return (
                <Pressable
                  key={r.id}
                  onPress={() => setReason(r.id)}
                  style={[styles.reason, on && styles.reasonOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                >
                  <Ionicons name={r.icon} size={20} color={on ? NAVY : "#64748B"} />
                  <Text style={[styles.reasonText, on && styles.reasonTextOn]}>{r.label}</Text>
                  <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={20} color={on ? NAVY : "#CBD5E1"} />
                </Pressable>
              );
            })}

            <TextInput
              style={styles.input}
              placeholder={reason === "OTHER" ? "Tell us what's wrong (required)" : "Add details (optional)"}
              placeholderTextColor="#94A3B8"
              value={details}
              onChangeText={setDetails}
              multiline
              maxLength={2000}
            />
            {reason === "COPYRIGHT" ? (
              <Pressable onPress={emailLegal} style={styles.linkRow} accessibilityRole="link">
                <Ionicons name="mail-outline" size={16} color={NAVY} />
                <Text style={styles.link}>Formal DMCA notice? Email legal@lunest.app</Text>
              </Pressable>
            ) : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <Pressable
            onPress={send}
            disabled={!canSend}
            style={[styles.send, !canSend && styles.sendOff]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSend }}
          >
            {sending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.sendText}>Send report</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(1,1,53,0.35)" },
  sheet: { backgroundColor: "#FFFFFF", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, width: "100%", maxWidth: 560, alignSelf: "center" },
  handle: { alignSelf: "center", width: 44, height: 5, borderRadius: 3, backgroundColor: "#E2E8F0", marginBottom: 10 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 20, fontWeight: "700", color: NAVY },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" },
  sub: { fontSize: 13, color: "#64748B", marginTop: 4, marginBottom: 14 },
  reason: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: "#E2E8F0", marginBottom: 8 },
  reasonOn: { borderColor: NAVY, backgroundColor: "#F5F7FF" },
  reasonText: { flex: 1, fontSize: 15, color: "#334155" },
  reasonTextOn: { color: NAVY, fontWeight: "600" },
  input: { minHeight: 88, borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 14, padding: 14, fontSize: 15, color: "#0F172A", textAlignVertical: "top", marginTop: 6 },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 },
  link: { color: NAVY, fontSize: 13, fontWeight: "600", textDecorationLine: "underline" },
  error: { color: "#DC2626", fontSize: 13, marginTop: 10 },
  send: { height: 52, borderRadius: 14, backgroundColor: NAVY, alignItems: "center", justifyContent: "center", marginTop: 14 },
  sendOff: { backgroundColor: "#94A3B8" },
  sendText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
