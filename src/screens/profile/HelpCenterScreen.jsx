import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useMemo, useState } from "react";
import {
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import ArrowLeft from "../../assets/icons/help-center/arrow-left.svg";
import BackCircle from "../../assets/icons/help-center/back-circle.svg";
import ChevronDown from "../../assets/icons/help-center/chevron-down.svg";
import OutlineBottom from "../../assets/icons/help-center/lunest-outline-bottom.svg";
import OutlineTop from "../../assets/icons/help-center/lunest-outline-top.svg";
import SearchIcon from "../../assets/icons/help-center/search.svg";
import { SettingsSection } from "../../components/profile";
import { HELP_ARTICLES, helpArticleUrl } from "../../constants/helpArticles";
import { HELP_CENTRE_FAQ, plainText } from "../../constants/helpCentreFaq";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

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

/** Renders "**bold**" markup as nested bold Text. */
function RichText({ text, style, boldStyle }) {
  const parts = text.split("**");
  return (
    <Text style={style}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <Text key={i} style={boldStyle}>
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

function FaqItem({ item, open, onToggle }) {
  return (
    <View style={styles.faqItem}>
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => [styles.faqQuestionRow, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <RichText text={item.q} style={styles.faqQuestion} boldStyle={styles.faqQuestionBold} />
        <View style={[styles.chevron, open && styles.chevronOpen]}>
          <ChevronDown width={7.223} height={4.213} />
        </View>
      </Pressable>
      {open && (
        <View style={styles.faqAnswerBox}>
          <RichText text={item.a} style={styles.faqAnswer} boldStyle={styles.faqAnswerBold} />
        </View>
      )}
    </View>
  );
}

// Help Centre (Figma "help center"): blue welcome header with search, the FAQ
// as expandable questions grouped by category, then website articles and
// Contact Support.
export default function HelpCenterScreen() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [openKey, setOpenKey] = useState(null);

  const q = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      HELP_CENTRE_FAQ.map((g) => ({
        ...g,
        items: g.items.filter(
          (it) => !q || plainText(it.q).toLowerCase().includes(q) || plainText(it.a).toLowerCase().includes(q),
        ),
      })).filter((g) => g.items.length > 0),
    [q],
  );

  const articleItems = useMemo(
    () =>
      HELP_ARTICLES.filter((a) => !q || a.question.toLowerCase().includes(q)).map((a) => ({
        id: a.slug,
        icon: "none",
        title: a.question,
        onPress: () => openArticle(a.slug),
      })),
    [q],
  );

  const supportItems = [
    {
      id: "contact",
      icon: "chat",
      title: "Contact Support",
      subtitle: "Send a message or email us",
      onPress: () => router.push("/report-problem"),
    },
  ];

  const toggle = (key) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenKey((current) => (current === key ? null : key));
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile");
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <View style={styles.outlineTop} pointerEvents="none">
            <OutlineTop width={154.784} height={190.403} />
          </View>
          <View style={styles.outlineBottom} pointerEvents="none">
            <OutlineBottom width={178.831} height={190.403} />
          </View>

          <View style={styles.titleBar}>
            <Pressable onPress={goBack} style={styles.backButton} hitSlop={8} accessibilityLabel="Go back">
              <View style={styles.backLayer}>
                <BackCircle width={40} height={40} />
              </View>
              <View style={styles.backArrow}>
                <ArrowLeft width={24} height={24} />
              </View>
            </Pressable>
            <Text style={styles.title}>Help Centre</Text>
          </View>

          <Text style={styles.welcome}>Welcome to the LUNEST Help Centre!</Text>
          <Text style={styles.intro}>
            Search our articles or browse by category to find the help you need—fast and easy.
          </Text>

          <View style={styles.searchBox}>
            <SearchIcon width={24} height={24} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search for an article..."
              placeholderTextColor="#3D3D3D"
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
            />
            {query ? (
              <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityLabel="Clear search">
                <Text style={styles.clear}>Clear</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.body}>
          {groups.length > 0 ? (
            <>
              <Text style={styles.faqHeading}>FAQ:</Text>
              {groups.map((group) => (
                <View key={group.category} style={styles.group}>
                  <Text style={styles.groupTitle}>{group.category};</Text>
                  <View style={styles.groupItems}>
                    {group.items.map((item) => {
                      const key = `${group.category}|${item.q}`;
                      return (
                        <FaqItem key={key} item={item} open={openKey === key} onToggle={() => toggle(key)} />
                      );
                    })}
                  </View>
                </View>
              ))}
            </>
          ) : (
            <Text style={styles.emptyText}>
              No questions match “{query.trim()}”. Try another word or contact support below.
            </Text>
          )}
        </View>

        {articleItems.length > 0 && <SettingsSection title="More articles" items={articleItems} />}
        <SettingsSection title="Support" items={supportItems} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  scroll: { paddingBottom: 48, alignItems: "center" },
  hero: {
    width: "100%",
    height: 277,
    backgroundColor: "#E0E9FF",
    borderBottomLeftRadius: 15,
    borderBottomRightRadius: 15,
    overflow: "hidden",
    paddingHorizontal: 18,
  },
  outlineTop: {
    position: "absolute",
    right: -115,
    top: -160,
    transform: [{ rotate: "-39.47deg" }],
  },
  outlineBottom: {
    position: "absolute",
    left: -96,
    bottom: -132,
    transform: [{ scaleY: -1 }, { rotate: "-154.24deg" }],
  },
  titleBar: { height: 86, justifyContent: "center", alignItems: "center" },
  backButton: {
    position: "absolute",
    left: 0,
    top: 18,
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  backLayer: { position: "absolute", left: 0, top: 0 },
  backArrow: { position: "absolute", left: 8, top: 8 },
  title: { fontSize: 18, fontWeight: "500", color: "#000000", marginTop: -2 },
  welcome: { fontSize: 14, fontWeight: "700", color: "#000000", marginTop: 8 },
  intro: { fontSize: 12, fontWeight: "500", color: "#000000", marginTop: 14, maxWidth: 291, lineHeight: 16 },
  searchBox: {
    position: "absolute",
    left: 18,
    right: 18,
    top: 190,
    height: 58,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#1B1C4B",
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 10,
    paddingRight: 14,
    gap: 10,
  },
  searchInput: { flex: 1, fontSize: 14, color: "#000000", paddingVertical: 0 },
  clear: { fontSize: 13, fontWeight: "500", color: "#192DFF" },
  body: { width: "100%", maxWidth: 720, paddingHorizontal: 18, paddingTop: 20, gap: 14 },
  faqHeading: { fontSize: 14, fontWeight: "700", color: "#000000" },
  group: { gap: 8, marginBottom: 1 },
  groupTitle: { fontSize: 12, fontWeight: "500", color: "#292929" },
  groupItems: { gap: 5 },
  faqItem: { width: "100%" },
  faqQuestionRow: {
    minHeight: 40,
    borderRadius: 5,
    backgroundColor: "#EDEDF5",
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  pressed: { opacity: 0.7 },
  faqQuestion: { flex: 1, fontSize: 12, fontWeight: "500", color: "#010135" },
  faqQuestionBold: { fontWeight: "700" },
  chevron: { width: 7.223, height: 4.213 },
  chevronOpen: { transform: [{ rotate: "180deg" }] },
  faqAnswerBox: { padding: 10 },
  faqAnswer: { fontSize: 10, lineHeight: 14, color: "#000000" },
  faqAnswerBold: { fontWeight: "700" },
  emptyText: { fontSize: 14, lineHeight: 20, color: "#6B6B6B" },
});
