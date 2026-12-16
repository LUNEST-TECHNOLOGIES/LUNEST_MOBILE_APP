/**
 * Delete account flow: checks what's still open (listings, wallet money, bookings), explains
 * what happens, collects an optional reason/feedback and asks the user to type DELETE.
 */
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from "react-native";
import { setDeletionLock } from "../../lib/deletionLock";
import apiClient from "../../services/apiClient";

const REASONS = [
  ["NOT_USING", "I don't use LUNEST any more"],
  ["FOUND_ALTERNATIVE", "I found another service"],
  ["PRIVACY", "Privacy concerns"],
  ["TOO_EXPENSIVE", "Too expensive"],
  ["BAD_EXPERIENCE", "I had a bad experience"],
  ["OTHER", "Something else"],
];

const BLOCKER_ICON = { ACTIVE_LISTINGS: "home-outline", WALLET_BALANCE: "wallet-outline", OPEN_BOOKINGS: "calendar-outline" };

export default function DeleteAccountSheet({ visible, onClose, onRequested }) {
  const [phase, setPhase] = useState("loading"); // loading | blocked | form | error
  const [status, setStatus] = useState(null);
  const [reason, setReason] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const onStatus = (res) => {
    const body = res?.body || {};
    setStatus(body);
    setPhase(body.canDelete ? "form" : "blocked");
  };
  const onFail = (e) => {
    if (e?.deletionLocked) return onClose?.();
    setError(e?.message || "Couldn't check your account. Try again.");
    setPhase("error");
  };
  const fetchStatus = () => apiClient.get("/v1/users/account-deletion/eligibility", { silent: true });
  const retry = () => { setPhase("loading"); setError(""); fetchStatus().then(onStatus, onFail); };

  // Mounted only while open (see LoginSecurityScreen), so each opening starts fresh.
  useEffect(() => {
    fetchStatus().then(onStatus, onFail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const typedDelete = confirmText.trim().toUpperCase() === "DELETE";

  const submit = async () => {
    if (!typedDelete || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await apiClient.post("/v1/users/request-account-deletion", {
        confirmText: confirmText.trim(), reason, feedback: feedback.trim() || undefined,
      }, { silent: true });
      const b = res?.body || {};
      onRequested?.(b);
      onClose?.();
      setDeletionLock({ deletionRequestedAt: b.deletionRequestedAt, scheduledFor: b.scheduledFor, requestId: b.requestId });
    } catch (e) {
      const blockers = e?.response?.body?.blockers;
      if (Array.isArray(blockers) && blockers.length) {
        setStatus((s) => ({ ...(s || {}), canDelete: false, blockers }));
        setPhase("blocked");
      } else {
        setError(e?.message || "Couldn't send your request. Try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => !submitting && onClose?.()}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>Delete your LUNEST account?</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} disabled={submitting} onPress={onClose}>
              <Ionicons name="close" size={24} color="#475569" />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
            {status?.rejectionReason ? (
              <View style={styles.notice}>
                <Text style={styles.noticeTitle}>Your last request was declined</Text>
                <Text style={styles.noticeText}>{status.rejectionReason}</Text>
              </View>
            ) : null}

            {phase === "loading" && <ActivityIndicator style={{ marginVertical: 40 }} color="#010135" />}

            {phase === "error" && (
              <View style={{ paddingVertical: 24, gap: 14 }}>
                <Text style={styles.text}>{error}</Text>
                <Pressable accessibilityRole="button" onPress={retry} style={styles.secondaryBtn}><Text style={styles.secondaryText}>Try again</Text></Pressable>
              </View>
            )}

            {phase === "blocked" && (
              <View style={{ gap: 14 }}>
                <Text style={styles.text}>Before we can delete your account, sort out the following. This protects your money and the people you&apos;re booked with.</Text>
                {(status?.blockers || []).map((b) => (
                  <View key={b.type} style={styles.blocker}>
                    <Ionicons name={BLOCKER_ICON[b.type] || "alert-circle-outline"} size={22} color="#B70808" />
                    <Text style={styles.blockerText}>{b.message}</Text>
                  </View>
                ))}
                <Text style={styles.muted}>When everything above is cleared, come back here to request deletion.</Text>
              </View>
            )}

            {phase === "form" && (
              <View style={{ gap: 16 }}>
                <Text style={styles.text}>Deleting your account removes your profile, personal information, listings and access to LUNEST.</Text>
                <View style={styles.card}>
                  <Info icon="lock-closed-outline" text="Your account is locked as soon as you ask. You can still sign in, but only to cancel or sign out." />
                  <Info icon="refresh-circle-outline" text={`You can cancel within ${status?.graceDays || 7} days. After that, deletion goes ahead.`} />
                  <Info icon="document-lock-outline" text="Some booking, payment and legal records may be kept where the law requires. They're restricted and not used as an active profile." />
                  <Info icon="alert-circle-outline" text="Once your account is deleted, it can't be restored." />
                </View>

                <Text style={styles.label}>Why are you leaving? (optional)</Text>
                <View style={styles.chips}>
                  {REASONS.map(([value, label]) => (
                    <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: reason === value }}
                      onPress={() => setReason(reason === value ? null : value)}
                      style={[styles.chip, reason === value && styles.chipOn]}>
                      <Text style={[styles.chipText, reason === value && styles.chipTextOn]}>{label}</Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.label}>Anything we could do better? (optional)</Text>
                <TextInput value={feedback} onChangeText={setFeedback} multiline maxLength={1000}
                  placeholder="Your feedback" placeholderTextColor="#94A3B8" style={[styles.input, styles.multiline]} />

                <Text style={styles.label}>Type DELETE to confirm</Text>
                <TextInput value={confirmText} onChangeText={setConfirmText} autoCapitalize="characters" autoCorrect={false}
                  placeholder="DELETE" placeholderTextColor="#CBD5E1" style={styles.input} accessibilityLabel="Type DELETE to confirm" />

                {error ? <Text style={styles.error}>{error}</Text> : null}
              </View>
            )}
          </ScrollView>

          {phase === "form" ? (
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" disabled={submitting} onPress={onClose} style={[styles.secondaryBtn, { flex: 1 }]}>
                <Text style={styles.secondaryText}>Keep account</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: !typedDelete || submitting }}
                disabled={!typedDelete || submitting} onPress={submit}
                style={[styles.dangerBtn, { flex: 1 }, (!typedDelete || submitting) && { opacity: 0.45 }]}>
                {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.dangerText}>Request deletion</Text>}
              </Pressable>
            </View>
          ) : phase === "blocked" ? (
            <Pressable accessibilityRole="button" onPress={onClose} style={[styles.primaryBtn, { marginTop: 16 }]}>
              <Text style={styles.dangerText}>Got it</Text>
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Info({ icon, text }) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={20} color="#010135" style={{ marginTop: 1 }} />
      <Text style={styles.infoText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 34, maxHeight: "92%", width: "100%", maxWidth: 560, alignSelf: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 12 },
  title: { flex: 1, fontSize: 20, fontWeight: "700", color: "#010135" },
  text: { fontSize: 15, lineHeight: 22, color: "#334155" },
  muted: { fontSize: 13, lineHeight: 19, color: "#64748B" },
  notice: { backgroundColor: "#FEF3C7", borderRadius: 12, padding: 14, marginBottom: 14 },
  noticeTitle: { fontSize: 13, fontWeight: "700", color: "#92400E", marginBottom: 4 },
  noticeText: { fontSize: 14, color: "#78350F", lineHeight: 20 },
  blocker: { flexDirection: "row", gap: 12, alignItems: "flex-start", backgroundColor: "#FEF2F2", borderRadius: 12, padding: 14 },
  blockerText: { flex: 1, fontSize: 14, lineHeight: 20, color: "#7F1D1D" },
  card: { backgroundColor: "#F6F7FB", borderRadius: 16, padding: 16, gap: 12 },
  infoRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  infoText: { flex: 1, fontSize: 14, lineHeight: 20, color: "#334155" },
  label: { fontSize: 13, fontWeight: "600", color: "#0F172A", marginBottom: -6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { backgroundColor: "#010135", borderColor: "#010135" },
  chipText: { fontSize: 13, color: "#334155" },
  chipTextOn: { color: "#fff" },
  input: { borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: "#0F172A" },
  multiline: { minHeight: 88, textAlignVertical: "top" },
  error: { color: "#B70808", fontSize: 14 },
  actions: { flexDirection: "row", gap: 12, marginTop: 16 },
  secondaryBtn: { height: 50, borderRadius: 25, backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" },
  secondaryText: { fontSize: 15, fontWeight: "600", color: "#0F172A" },
  dangerBtn: { height: 50, borderRadius: 25, backgroundColor: "#B70808", alignItems: "center", justifyContent: "center" },
  primaryBtn: { height: 50, borderRadius: 25, backgroundColor: "#010135", alignItems: "center", justifyContent: "center" },
  dangerText: { fontSize: 15, fontWeight: "600", color: "#fff" },
});
