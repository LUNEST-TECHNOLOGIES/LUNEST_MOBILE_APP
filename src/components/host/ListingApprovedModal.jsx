import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const NAVY = "#010135";
const COLORS = ["#F43F5E", "#FBBF24", "#34D399", "#60A5FA", "#A78BFA", "#FB923C", "#22D3EE", "#84CC16"];

// Same sheet as a regular announcement (full height, rounded top, close, title,
// body, button at the bottom) with confetti falling across the top half.
export default function ListingApprovedModal({ visible, propertyName, onClose, onViewLiveListing }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const maxW = Math.min(width, 560);
  const sheetTop = Platform.OS === "web" ? Math.max(insets.top, 16) + 8 : insets.top + 12;

  const pieces = useMemo(
    () =>
      Array.from({ length: 46 }, (_, i) => ({
        left: ((i * 47 + 11) % 100) / 100,
        size: 5 + ((i * 7) % 9),
        long: i % 3 === 0,
        color: COLORS[i % COLORS.length],
        delay: (i * 97) % 1400,
        duration: 2200 + ((i * 131) % 1600),
        spin: i % 2 ? 1 : -1,
        drift: ((i * 29) % 40) - 20,
      })),
    [],
  );
  const [progress] = useState(() => pieces.map(() => new Animated.Value(0)));

  useEffect(() => {
    if (!visible) return undefined;
    const animations = progress.map((value, i) => {
      value.setValue(0);
      return Animated.loop(
        Animated.sequence([
          Animated.delay(pieces[i].delay),
          Animated.timing(value, { toValue: 1, duration: pieces[i].duration, easing: Easing.linear, useNativeDriver: true }),
        ]),
        { iterations: 3 },
      );
    });
    Animated.parallel(animations).start();
    return () => animations.forEach((a) => a.stop());
  }, [visible, progress, pieces]);

  const fallTo = height * 0.55;

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={[styles.sheet, { marginTop: sheetTop, width: maxW }]}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {pieces.map((p, i) => (
              <Animated.View
                key={i}
                style={{
                  position: "absolute",
                  left: p.left * maxW,
                  top: -20,
                  width: p.long ? p.size * 0.45 : p.size,
                  height: p.long ? p.size * 1.8 : p.size,
                  borderRadius: p.long ? 1 : 2,
                  backgroundColor: p.color,
                  opacity: progress[i].interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
                  transform: [
                    { translateY: progress[i].interpolate({ inputRange: [0, 1], outputRange: [0, fallTo] }) },
                    { translateX: progress[i].interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.drift, 0] }) },
                    { rotate: progress[i].interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${p.spin * 540}deg`] }) },
                  ],
                }}
              />
            ))}
          </View>

          <View style={styles.closeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close approval announcement"
              hitSlop={12}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={[styles.content, { paddingBottom: insets.bottom + 18 }]}>
            <View style={styles.middle}>
              <View style={styles.check}>
                <Ionicons name="checkmark" size={64} color="#FFFFFF" />
              </View>
              <Text accessibilityRole="header" style={styles.title}>Your property is approved!</Text>
              <Text style={styles.body}>
                {propertyName ? `“${propertyName}” is now live on LUNEST and ready for guests. ` : "Your listing is now live on LUNEST and ready for guests. "}
                Keep your calendar and pricing up to date so guests can book with confidence.
              </Text>
            </View>

            <Pressable accessibilityRole="button" onPress={onViewLiveListing} style={styles.cta}>
              <Text style={styles.ctaText}>View live listing</Text>
            </Pressable>
            <View style={styles.grabber} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: "center", backgroundColor: "rgba(1,1,53,0.35)" },
  sheet: { flex: 1, backgroundColor: "#F7F7F5", borderTopLeftRadius: 32, borderTopRightRadius: 32, overflow: "hidden" },
  closeRow: { flexDirection: "row", justifyContent: "flex-end", paddingTop: 20, paddingHorizontal: 20, zIndex: 2 },
  closeButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: NAVY, alignItems: "center", justifyContent: "center" },
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 8 },
  // Centred, sitting a little above the true middle
  middle: { flex: 1, justifyContent: "center", alignItems: "center", paddingBottom: 72 },
  check: { width: 118, height: 118, borderRadius: 59, backgroundColor: "#16A34A", alignItems: "center", justifyContent: "center", marginBottom: 24 },
  title: { color: NAVY, fontSize: 30, lineHeight: 36, fontWeight: "700", letterSpacing: -0.5, textAlign: "center" },
  body: { color: "#475569", fontSize: 17, lineHeight: 25, marginTop: 14, textAlign: "center", maxWidth: 420 },
  cta: { height: 54, borderRadius: 14, backgroundColor: NAVY, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  grabber: { alignSelf: "center", width: 72, height: 5, borderRadius: 3, marginTop: 22, opacity: 0.35, backgroundColor: NAVY },
});
