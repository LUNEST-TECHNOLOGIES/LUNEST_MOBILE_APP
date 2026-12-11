import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SettingsSection } from "../../components/profile";
import { HELP_ARTICLES, helpArticleUrl } from "../../constants/helpArticles";

const openArticle = async (slug) => {
  const url = helpArticleUrl(slug);
  if (Platform.OS === "web") {
    window.open(url, "_blank", "noopener");
    return;
  }
  try {
    await WebBrowser.openBrowserAsync(url, {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
      controlsColor: "#192DFF",
      toolbarColor: "#FFFFFF",
      enableBarCollapsing: true,
      showTitle: true,
    });
  } catch (error) {
    console.warn("Could not open help article", error);
  }
};

// Help Centre: the website FAQ as a list (each opens its article in an
// in-app browser) plus Contact Support, in the Profile list style.
export default function HelpCenterScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const contentWidth = width >= 768 ? Math.min(width - 48, 720) : Math.min(width - 40, 400);
  const [query, setQuery] = useState("");

  const faqItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HELP_ARTICLES.filter((a) => !q || a.question.toLowerCase().includes(q)).map((a) => ({
      id: a.slug,
      icon: "none",
      title: a.question,
      onPress: () => openArticle(a.slug),
    }));
  }, [query]);

  const supportItems = [
    {
      id: "contact",
      icon: "chat",
      title: "Contact Support",
      subtitle: "Send a message or email us",
      onPress: () => router.push("/report-problem"),
    },
  ];

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile");
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={goBack} style={styles.backButton} hitSlop={8} accessibilityLabel="Go back">
          <Ionicons name="chevron-back" size={24} color="#000" />
        </Pressable>
        <Text style={styles.headerTitle}>Help Centre</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.searchBox, { width: contentWidth }]}>
          <Ionicons name="search" size={18} color="#8A8A8A" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search questions"
            placeholderTextColor="#8A8A8A"
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color="#8A8A8A" />
            </Pressable>
          ) : null}
        </View>

        {faqItems.length > 0 ? (
          <SettingsSection title="Frequently asked questions" items={faqItems} />
        ) : (
          <Text style={[styles.emptyText, { width: contentWidth }]}>
            No questions match “{query.trim()}”. Try another word or contact support below.
          </Text>
        )}

        <SettingsSection title="Support" items={supportItems} />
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
  content: { alignItems: "center", paddingHorizontal: 20, paddingTop: 20, paddingBottom: 48 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E7E7E7",
    backgroundColor: "#FFFFFF",
    marginBottom: 20,
  },
  searchInput: { flex: 1, fontSize: 15, color: "#000", paddingVertical: 0 },
  emptyText: { marginBottom: 20, fontSize: 14, lineHeight: 20, color: "#6B6B6B" },
});
