import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SettingsSection } from "../../components/profile";

const SUPPORT_EMAIL = "support@lunest.app";

// Report a Problem: two ways to reach the LUNEST team, in the Profile list style.
export default function ReportProblemScreen() {
  const router = useRouter();

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile");
  };

  const emailUs = async () => {
    const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Problem report")}`;
    try {
      await Linking.openURL(url);
    } catch {
      await Clipboard.setStringAsync(SUPPORT_EMAIL).catch(() => {});
      Alert.alert("No email app found", `We copied ${SUPPORT_EMAIL} so you can paste it into any email app.`);
    }
  };

  const items = [
    {
      id: "chat",
      icon: "chat",
      title: "Send a message",
      subtitle: "Chat with LUNEST Support",
      onPress: () => router.push("/support-chat"),
    },
    {
      id: "email",
      icon: "mail",
      title: "Email us",
      subtitle: SUPPORT_EMAIL,
      onPress: emailUs,
    },
  ];

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={goBack} style={styles.backButton} hitSlop={8} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={24} color="#000" />
        </Pressable>
        <Text style={styles.headerTitle}>Report a Problem</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <SettingsSection title="Contact us" items={items} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "#FFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F5F5F5",
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: "600", color: "#000000" },
  headerSpacer: { width: 32 },
  content: { alignItems: "center", paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40 },
});
