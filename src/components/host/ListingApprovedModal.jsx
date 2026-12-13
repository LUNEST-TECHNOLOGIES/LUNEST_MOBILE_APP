import { useEffect, useRef } from "react";
import { Animated, Modal, Pressable, StyleSheet, Text, View } from "react-native";

const CONFETTI = Array.from({ length: 24 }, (_, index) => ({
  left: `${(index * 41 + 7) % 100}%`,
  top: `${(index * 67 + 4) % 48}%`,
  color: ["#F43F5E", "#FBBF24", "#34D399", "#60A5FA", "#A78BFA"][index % 5],
  rotate: `${(index * 37) % 180}deg`,
}));

export default function ListingApprovedModal({ visible, propertyName, onClose, onViewLiveListing }) {
  const fall = useRef(new Animated.Value(-100)).current;
  useEffect(() => {
    if (!visible) return undefined;
    fall.setValue(-100);
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(fall, { toValue: 280, duration: 1800, useNativeDriver: true }),
      Animated.timing(fall, { toValue: -100, duration: 0, useNativeDriver: true }),
    ]), { iterations: 2 });
    animation.start();
    return () => animation.stop();
  }, [visible, fall]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Animated.View pointerEvents="none" style={[styles.confettiLayer, { transform: [{ translateY: fall }] }]}>
          {CONFETTI.map((piece, index) => <View key={index} style={[styles.confetti, { left: piece.left, top: piece.top, backgroundColor: piece.color, transform: [{ rotate: piece.rotate }] }]} />)}
        </Animated.View>
        <View style={styles.sheet}>
          <View style={styles.closeRow}>
            <Pressable style={styles.closeButton} onPress={onClose} accessibilityLabel="Close approval announcement">
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>
          <View style={styles.card}>
          <View style={styles.icon}><Text style={styles.iconText}>✓</Text></View>
          <Text style={styles.title}>Your property is approved!</Text>
          <Text style={styles.message}>Your listing is now live on LUNEST.{propertyName ? ` “${propertyName}” is ready for guests.` : ""}</Text>
          <Pressable style={styles.button} onPress={onViewLiveListing} accessibilityRole="button">
            <Text style={styles.buttonText}>View live listing</Text>
          </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(1,1,53,0.35)", justifyContent: "flex-end", overflow: "hidden" },
  confettiLayer: { ...StyleSheet.absoluteFillObject, zIndex: 1 },
  confetti: { position: "absolute", width: 9, height: 15, borderRadius: 2, transform: [{ rotate: "20deg" }] },
  sheet: { width: "100%", backgroundColor: "#FFFFFF", borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingBottom: 28, zIndex: 2 },
  closeRow: { flexDirection: "row", justifyContent: "flex-end", paddingTop: 18, paddingHorizontal: 20 },
  closeButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#F1F5F9", justifyContent: "center", alignItems: "center" },
  closeText: { fontSize: 28, lineHeight: 32, color: "#010135" },
  card: { width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: 24, paddingTop: 8, alignItems: "center", zIndex: 2 },
  icon: { width: 76, height: 76, borderRadius: 38, backgroundColor: "#DCFCE7", justifyContent: "center", alignItems: "center", marginBottom: 18 },
  iconText: { fontSize: 42, fontWeight: "800", color: "#16A34A" },
  title: { color: "#010135", fontSize: 27, lineHeight: 34, fontWeight: "700", letterSpacing: -0.5, textAlign: "center", marginTop: 4 },
  message: { color: "#475569", fontSize: 15, lineHeight: 23, textAlign: "center", marginTop: 12 },
  button: { height: 54, backgroundColor: "#010135", borderRadius: 14, justifyContent: "center", alignItems: "center", alignSelf: "stretch", marginTop: 24, paddingHorizontal: 18 },
  buttonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
});
