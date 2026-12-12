import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  AppState,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import ArrowLeft from "../../assets/icons/help-center/arrow-left.svg";
import ArrowForward from "../../assets/icons/notification-settings/arrow-forward.svg";
import {
  NOTIFICATION_GROUPS,
  getDevicePermission,
  getPreferences,
  openDeviceSettings,
  requestDevicePermission,
  setPreferences,
} from "../../services/notificationPreferences";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/** Figma "small toggle": 47.5 × 32.5 navy track, 26.75 white knob. */
function SmallToggle({ value, onChange, disabled, label }) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      style={[styles.toggle, !value && styles.toggleOff, disabled && styles.toggleDisabled]}
    >
      <View style={[styles.knob, value ? styles.knobOn : styles.knobOff]} />
    </Pressable>
  );
}

const PERMISSION_TEXT = {
  granted: "On. LUNEST can send notifications to this device.",
  denied: "Off in your device settings. Turn them on to get booking and message alerts.",
  undetermined: "Allow notifications to get booking updates, messages and reminders.",
  unsupported: "This browser doesn't support notifications.",
};

// Profile > Notification Settings (Figma "Notification", node 108:51544):
// grouped switches per notification type with "Enable All", tied to the
// device's notification permission.
export default function NotificationSettingsScreen() {
  const router = useRouter();
  const [prefs, setPrefs] = useState(null);
  const [permission, setPermission] = useState("undetermined");
  const [expanded, setExpanded] = useState({ bookings: true, account: true });

  const refreshPermission = useCallback(() => {
    getDevicePermission().then(setPermission);
  }, []);

  useEffect(() => {
    getPreferences().then((p) => setPrefs({ ...p }));
  }, []);

  // Re-check when the screen is shown and when returning from device Settings.
  useFocusEffect(refreshPermission);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && refreshPermission());
    return () => sub.remove();
  }, [refreshPermission]);

  const granted = permission === "granted";

  const ensurePermission = async () => {
    if (granted || permission === "unsupported") return;
    const next = await requestDevicePermission();
    setPermission(next);
  };

  const update = async (changes) => {
    const turningOn = Object.values(changes).some(Boolean);
    setPrefs((p) => ({ ...p, ...changes }));
    await setPreferences(changes);
    if (turningOn) ensurePermission();
  };

  const toggleGroup = (key) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((e) => ({ ...e, [key]: !e[key] }));
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile");
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.titleBar}>
        <Pressable onPress={goBack} style={styles.backButton} hitSlop={8} accessibilityLabel="Go back">
          <ArrowLeft width={24} height={24} />
        </Pressable>
        <Text style={styles.title}>Notification</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Device permission: every switch below depends on it. */}
        <View style={styles.permissionCard}>
          <View style={styles.row}>
            <Text style={styles.groupTitle}>Allow Notifications</Text>
            <SmallToggle
              value={granted}
              disabled={permission === "unsupported"}
              label="Allow notifications on this device"
              onChange={() => (granted ? openDeviceSettings() : ensurePermission())}
            />
          </View>
          <Text style={styles.permissionText}>{PERMISSION_TEXT[permission] || PERMISSION_TEXT.undetermined}</Text>
          {permission === "denied" && Platform.OS !== "web" && (
            <Pressable onPress={openDeviceSettings} hitSlop={6}>
              <Text style={styles.link}>Open device settings</Text>
            </Pressable>
          )}
          {granted && Platform.OS !== "web" && (
            <Text style={styles.hint}>To turn all notifications off, use your device settings.</Text>
          )}
        </View>

        {prefs &&
          NOTIFICATION_GROUPS.map((group) => {
            const allOn = group.items.every((i) => prefs[i.key] !== false);
            const open = !!expanded[group.key];
            return (
              <View key={group.key} style={styles.group}>
                <Pressable
                  style={styles.row}
                  onPress={() => toggleGroup(group.key)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                >
                  <Text style={styles.groupTitle}>{group.title}</Text>
                  <View style={styles.groupActions}>
                    <Pressable
                      hitSlop={8}
                      onPress={() =>
                        update(Object.fromEntries(group.items.map((i) => [i.key, !allOn])))
                      }
                    >
                      <Text style={styles.enableAll}>{allOn ? "Disable All" : "Enable All"}</Text>
                    </Pressable>
                    <View style={[styles.arrow, open && styles.arrowOpen]}>
                      <ArrowForward width={7.406} height={14} />
                    </View>
                  </View>
                </Pressable>
                {open &&
                  group.items.map((item) => (
                    <View key={item.key} style={styles.row}>
                      <Text style={[styles.itemLabel, !granted && styles.itemLabelMuted]}>{item.label}</Text>
                      <SmallToggle
                        value={prefs[item.key] !== false}
                        label={item.label}
                        onChange={(v) => update({ [item.key]: v })}
                      />
                    </View>
                  ))}
              </View>
            );
          })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  titleBar: { height: 60, alignItems: "center", justifyContent: "center" },
  backButton: { position: "absolute", left: 20, top: 18, width: 24, height: 24 },
  title: { fontSize: 18, fontWeight: "500", color: "#000000" },
  content: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 60, gap: 20, width: "100%", maxWidth: 720, alignSelf: "center" },
  permissionCard: {
    borderRadius: 12,
    backgroundColor: "#F5F7FF",
    paddingBottom: 14,
  },
  permissionText: { fontSize: 13, lineHeight: 18, color: "#4F4F4F", paddingHorizontal: 15 },
  hint: { fontSize: 12, lineHeight: 16, color: "#8A8A8A", paddingHorizontal: 15, marginTop: 6 },
  link: { fontSize: 14, fontWeight: "500", color: "#192DFF", paddingHorizontal: 15, marginTop: 8 },
  group: {},
  row: {
    minHeight: 48,
    paddingHorizontal: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  groupTitle: { fontSize: 16, fontWeight: "700", color: "#000000", flexShrink: 1 },
  groupActions: { flexDirection: "row", alignItems: "center", gap: 16 },
  enableAll: { fontSize: 14, fontWeight: "500", color: "#192DFF" },
  arrow: { width: 7.406, height: 14, alignItems: "center", justifyContent: "center" },
  arrowOpen: { transform: [{ rotate: "90deg" }] },
  itemLabel: { fontSize: 16, fontWeight: "500", color: "#292929", flexShrink: 1 },
  itemLabelMuted: { color: "#8A8A8A" },
  toggle: {
    width: 47.466,
    height: 32.508,
    borderRadius: 21.692,
    backgroundColor: "#010135",
    justifyContent: "center",
  },
  toggleOff: { backgroundColor: "#D9D9E3" },
  toggleDisabled: { opacity: 0.4 },
  knob: {
    position: "absolute",
    width: 26.754,
    height: 26.754,
    borderRadius: 28.923,
    backgroundColor: "#FFFFFF",
    top: 2.877,
  },
  knobOn: { left: 17.35 },
  knobOff: { left: 3.36 },
});
