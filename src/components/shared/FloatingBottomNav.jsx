import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useProductTour } from "../../context/ProductTourContext";
import useUnreadMessageCount from "../../hooks/useUnreadMessageCount";
import useActiveBookingCount from "../../hooks/useActiveBookingCount";
import { configService } from "../../services/configService";
import profileService from "../../services/profileService";
import { resolveImageUrlSync } from "../../utils/imageUtils";
import { TourAnchor } from "../tour";

/**
 * Shared FloatingBottomNav for Guest and Host modes across Native (iOS/Android), Web, and PWA.
 * Features platform-tuned glass/blur material, native haptic feedback, PWA safe-area bottom insets,
 * web hover states, active indicator pill, and WCAG accessibility attributes.
 */
const FloatingBottomNav = ({
  tabs,
  role = "guest",
  activeTab: propActiveTab,
  onTabPress: propOnTabPress,
  resolveActiveTab,
}) => {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();

  const [profileAvatarUri, setProfileAvatarUri] = useState(null);
  const [resolvedAvatarUri, setResolvedAvatarUri] = useState(null);
  const { tourState } = useProductTour();
  const unreadMessagesCount = useUnreadMessageCount(role, tourState !== "in_progress");
  const activeBookingCount = useActiveBookingCount(role, tourState !== "in_progress");
  const pressScales = useRef(
    Object.fromEntries(tabs.map((tab) => [tab.key, new Animated.Value(1)]))
  ).current;

  const loadProfileAvatar = useCallback(async () => {
    try {
      const avatarUri = await profileService.getAvatarUri();
      setProfileAvatarUri(avatarUri);
    } catch (_error) {
      // Ignore avatar cache errors
    }
  }, []);

  useEffect(() => {
    const loadAvatarTask = Promise.resolve().then(loadProfileAvatar);
    const unsubscribe = profileService.addListener((profileData) => {
      if (profileData?.avatarUri !== undefined) {
        setProfileAvatarUri(profileData.avatarUri);
      }
    });
    return () => {
      loadAvatarTask.catch(() => {});
      unsubscribe();
    };
  }, [loadProfileAvatar]);

  useEffect(() => {
    const resolveAvatar = async () => {
      if (!profileAvatarUri) {
        setResolvedAvatarUri(null);
        return;
      }
      if (
        profileAvatarUri.startsWith("http") ||
        profileAvatarUri.startsWith("blob:")
      ) {
        setResolvedAvatarUri(profileAvatarUri);
        return;
      }
      try {
        const baseUrl = await configService.getBaseURL();
        setResolvedAvatarUri(resolveImageUrlSync(profileAvatarUri, baseUrl));
      } catch (_error) {
        setResolvedAvatarUri(profileAvatarUri);
      }
    };
    resolveAvatar();
  }, [profileAvatarUri]);

  useEffect(() => {
    if (pathname && pathname.includes("profile")) {
      Promise.resolve().then(loadProfileAvatar);
    }
  }, [pathname, loadProfileAvatar]);

  const activeTab = propActiveTab || resolveActiveTab(pathname || "");

  // iOS-style glass capsule with a sliding selection lens: web/PWA and Android
  // (iOS itself uses the native Liquid Glass tab bar). A soft grey capsule
  // glides to the selected tab, like the native iOS tab bar.
  const IOS_WEB = Platform.OS === "web" || Platform.OS === "android";
  const [rowWidth, setRowWidth] = useState(0);
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.key === activeTab));
  const lensX = useRef(new Animated.Value(0)).current;
  const lensReady = useRef(false);
  useEffect(() => {
    if (!IOS_WEB || !rowWidth) return;
    const target = (rowWidth / tabs.length) * activeIndex;
    if (!lensReady.current) {
      lensX.setValue(target);
      lensReady.current = true;
      return;
    }
    Animated.spring(lensX, { toValue: target, useNativeDriver: false, speed: 18, bounciness: 6 }).start();
  }, [IOS_WEB, rowWidth, activeIndex, tabs.length, lensX]);

  const handleTabPress = (tab) => {
    if (Platform.OS !== "web") {
      Haptics.selectionAsync().catch(() => {});
    }
    if (propOnTabPress) {
      propOnTabPress(tab.key);
      return;
    }
    if (activeTab !== tab.key) {
      router.replace(tab.route);
    }
  };

  const isTablet = screenWidth >= 768;
  const isWebDesktop = Platform.OS === "web" && screenWidth >= 1024;
  const isWebCompactRail = isWebDesktop && screenWidth < 1280;
  const webRailWidth = isWebCompactRail ? 76 : 232;
  const isSmallScreen = screenWidth < 380;
  const isShortScreen = screenHeight < 700;

  const iconSize = IOS_WEB && !isWebDesktop
    ? (isSmallScreen ? 22 : 24)
    : isSmallScreen ? 18 : isTablet ? 22 : isShortScreen ? 19 : 20;
  const fontSize = IOS_WEB && !isWebDesktop
    ? 10
    : isSmallScreen ? 10 : isTablet ? 11.5 : 10.5;

  const floatingBottom = Platform.select({
    ios: Math.max(insets.bottom, 10) + 4,
    android: Math.max(insets.bottom, 10) + 6,
    web: undefined,
    default: 14,
  });

  const webSafeBottomStyle =
    Platform.OS === "web"
      ? { bottom: "calc(14px + env(safe-area-inset-bottom, 0px))" }
      : { bottom: floatingBottom };

  return (
    <View
      style={[
        styles.floatingWrapper,
        isWebDesktop && [styles.webDesktopWrapper, { width: webRailWidth }],
        !isWebDesktop && webSafeBottomStyle,
      ]}
      pointerEvents="box-none"
    >
      <View
        accessibilityRole="tablist"
        style={[
          styles.pillContainer,
          isTablet && styles.pillContainerTablet,
          isWebDesktop && styles.webDesktopContainer,
        ]}
      >
        {Platform.OS === "ios" && (
          <BlurView
            intensity={94}
            tint="systemUltraThinMaterialLight"
            style={[StyleSheet.absoluteFill, { borderRadius: 34 }]}
          />
        )}
        <View style={[StyleSheet.absoluteFill, styles.bgOverlay]} />
        <View style={styles.specularHighlight} pointerEvents="none" />

        <View
          style={[styles.tabsRow, isWebDesktop && styles.webDesktopTabsRow, IOS_WEB && !isWebDesktop && styles.tabsRowIos]}
          onLayout={IOS_WEB && !isWebDesktop ? (e) => setRowWidth(e.nativeEvent.layout.width) : undefined}
        >
          {IOS_WEB && !isWebDesktop && rowWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.iosLens,
                { width: rowWidth / tabs.length, transform: [{ translateX: lensX }] },
              ]}
            />
          )}
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            const IconComponent = tab.Icon;
            const iconColor = isActive ? "#192DFF" : "#64748B";
            const textColor = isActive ? "#192DFF" : "#64748B";
            const isProfileTab = tab.key === "profile";
            const badgeCount =
              tab.key === "messages"
                ? unreadMessagesCount
                : tab.key === "bookings"
                  ? activeBookingCount
                  : 0;
            const a11yLabel =
              badgeCount > 0
                ? `${tab.label}, ${badgeCount} ${tab.key === "bookings" ? "active bookings" : "unread messages"}`
                : tab.label;

            const tabElement = (
              <Pressable
                key={tab.key}
                style={({ hovered }) => [
                  styles.tab,
                  isWebDesktop && styles.webDesktopTab,
                  Platform.OS === "web" && {
                    cursor: "pointer",
                    transition: "transform 160ms ease",
                  },
                  Platform.OS === "web" && hovered && !isActive && styles.tabWebHover,
                ]}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={a11yLabel}
                onPress={() => handleTabPress(tab)}
                onPressIn={() =>
                  Animated.spring(pressScales[tab.key], {
                    toValue: 0.93,
                    useNativeDriver: true,
                    speed: 32,
                    bounciness: 5,
                  }).start()
                }
                onPressOut={() =>
                  Animated.spring(pressScales[tab.key], {
                    toValue: 1,
                    useNativeDriver: true,
                    speed: 24,
                    bounciness: 6,
                  }).start()
                }
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              >
                {({ pressed }) => (
                  <Animated.View
                    style={[
                      styles.capsule,
                      isWebDesktop && styles.webDesktopCapsule,
                      isWebCompactRail && styles.webDesktopCompactCapsule,
                      isActive && !(IOS_WEB && !isWebDesktop) && styles.capsuleActive,
                      pressed && Platform.OS !== "ios" && styles.pressed,
                      { transform: [{ scale: pressScales[tab.key] }] },
                    ]}
                  >
                    {isActive && !isWebDesktop && !IOS_WEB && <View style={styles.activeTopIndicator} pointerEvents="none" />}

                    {isProfileTab && resolvedAvatarUri ? (
                      <View
                        style={[
                          styles.profileImageContainer,
                          { width: iconSize + 3, height: iconSize + 3 },
                          isActive && styles.profileImageActive,
                        ]}
                      >
                        <Image
                          source={{ uri: resolvedAvatarUri }}
                          style={[
                            styles.profileImage,
                            { width: iconSize, height: iconSize },
                          ]}
                          contentFit="cover"
                          cachePolicy="disk"
                          transition={200}
                        />
                      </View>
                    ) : (
                      <View style={styles.iconWrapper}>
                        <IconComponent
                          width={iconSize}
                          height={iconSize}
                          color={iconColor}
                          active={isActive}
                        />
                        {badgeCount > 0 && (
                          <View style={styles.unreadBadge}>
                            <Text style={styles.unreadBadgeText}>
                              {badgeCount > 99 ? "99+" : badgeCount}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    {!isWebCompactRail && <Text
                      style={[
                        styles.label,
                        isWebDesktop && styles.webDesktopLabel,
                        {
                          fontSize: isWebDesktop ? 14 : fontSize,
                          color: textColor,
                          fontWeight: isActive ? (IOS_WEB ? "600" : "700") : "500",
                          ...(IOS_WEB && !isWebDesktop && styles.iosLabel),
                        },
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {tab.label}
                    </Text>}
                  </Animated.View>
                )}
              </Pressable>
            );

            if (tab.anchorId) {
              return (
                <TourAnchor key={tab.key} id={tab.anchorId} style={{ flex: isWebDesktop ? 0 : 1 }}>
                  {tabElement}
                </TourAnchor>
              );
            }

            return tabElement;
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  floatingWrapper: {
    position: Platform.OS === "web" ? "fixed" : "absolute",
    left: 14,
    right: 14,
    zIndex: 1000,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  webDesktopWrapper: {
    top: 0,
    bottom: 0,
    left: 0,
    right: undefined,
    width: 232,
    alignItems: "stretch",
    justifyContent: "flex-start",
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 24,
    borderRightWidth: 1,
    borderRightColor: "rgba(15, 23, 42, 0.08)",
    backgroundColor: "rgba(255,255,255,0.90)",
    backdropFilter: "blur(26px) saturate(170%)",
    WebkitBackdropFilter: "blur(26px) saturate(170%)",
  },
  pillContainer: {
    width: "100%",
    maxWidth: 448,
    borderRadius: 34,
    overflow: "hidden",
    borderWidth: 1,
    borderColor:
      Platform.OS === "ios"
        ? "rgba(255, 255, 255, 0.56)"
        : "rgba(15, 23, 42, 0.08)",
    paddingVertical: 5,
    paddingHorizontal: 6,
    backgroundColor:
      Platform.OS === "ios"
        ? "rgba(255, 255, 255, 0.0)"
        : "rgba(255, 255, 255, 0.96)",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 14,
    ...(Platform.OS === "web" && {
      // iOS 26-style glass: full capsule, strong frosted blur, hairline edge.
      borderRadius: 999,
      paddingVertical: 4,
      paddingHorizontal: 4,
      borderWidth: 0.5,
      borderColor: "rgba(0, 0, 0, 0.08)",
      backdropFilter: "blur(30px) saturate(180%)",
      WebkitBackdropFilter: "blur(30px) saturate(180%)",
      backgroundColor: "rgba(255, 255, 255, 0.72)",
      boxShadow: "0 8px 32px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.06), inset 0 0.5px 0 rgba(255, 255, 255, 0.9)",
    }),
    ...(Platform.OS === "android" && {
      // Same capsule as web; Android has no cheap live backdrop blur, so a
      // near-opaque frosted white keeps text behind it from showing through.
      borderRadius: 999,
      paddingVertical: 4,
      paddingHorizontal: 4,
      borderWidth: 0.5,
      borderColor: "rgba(0, 0, 0, 0.08)",
      backgroundColor: "rgba(255, 255, 255, 0.94)",
      elevation: 12,
    }),
  },
  webDesktopContainer: {
    width: "100%",
    maxWidth: undefined,
    borderRadius: 0,
    overflow: "visible",
    borderWidth: 0,
    paddingVertical: 0,
    paddingHorizontal: 0,
    backgroundColor: "transparent",
    shadowOpacity: 0,
    elevation: 0,
    backdropFilter: "none",
    WebkitBackdropFilter: "none",
    boxShadow: "none",
  },
  pillContainerTablet: {
    maxWidth: 540,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  bgOverlay: {
    borderRadius: 34,
    backgroundColor:
      Platform.OS === "ios"
        ? "rgba(255, 255, 255, 0.0)"
        : Platform.OS === "web"
          ? "rgba(255, 255, 255, 0.35)"
          : "rgba(255, 255, 255, 0)",
  },
  specularHighlight: {
    position: "absolute",
    top: 1,
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    borderRadius: 1,
    zIndex: 5,
  },
  tabsRowIos: {
    gap: 0,
    position: "relative",
  },
  iosLens: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 999,
    backgroundColor: "rgba(0, 0, 0, 0.06)",
  },
  iosLabel: {
    letterSpacing: 0.1,
    marginTop: 2,
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif',
  },
  tabsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
    gap: 2,
  },
  webDesktopTabsRow: {
    flexDirection: "column",
    alignItems: "stretch",
    justifyContent: "flex-start",
    gap: 6,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
  },
  webDesktopTab: {
    flex: 0,
    alignItems: "stretch",
    borderRadius: 12,
  },
  tabWebHover: {
    backgroundColor: "rgba(25, 45, 255, 0.05)",
  },
  capsule: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderRadius: 22,
    width: "100%",
    minHeight: 46,
    borderWidth: 1,
    borderColor: "transparent",
    backgroundColor: "transparent",
    position: "relative",
  },
  webDesktopCapsule: {
    flexDirection: "row",
    justifyContent: "flex-start",
    gap: 14,
    paddingVertical: 11,
    paddingHorizontal: 13,
    minHeight: 48,
    borderRadius: 12,
  },
  webDesktopCompactCapsule: {
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  capsuleActive: {
    backgroundColor:
      Platform.OS === "ios"
        ? "rgba(255, 255, 255, 0.45)"
        : "rgba(25, 45, 255, 0.10)",
    borderColor:
      Platform.OS === "ios"
        ? "rgba(255, 255, 255, 0.65)"
        : "rgba(25, 45, 255, 0.18)",
  },
  activeTopIndicator: {
    position: "absolute",
    top: 2,
    width: 18,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: "#192DFF",
  },
  pressed: {
    opacity: 0.78,
  },
  label: {
    textAlign: "center",
    letterSpacing: -0.2,
    marginTop: 3,
  },
  webDesktopLabel: {
    textAlign: "left",
    marginTop: 0,
    letterSpacing: 0,
    flex: 1,
  },
  profileImageContainer: {
    borderRadius: 50,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  profileImageActive: {
    borderColor: "#192DFF",
  },
  profileImage: {
    borderRadius: 50,
  },
  iconWrapper: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadge: {
    position: "absolute",
    top: -5,
    right: -10,
    backgroundColor: "#EF4444",
    borderRadius: 9,
    minWidth: 17,
    height: 17,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  unreadBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
    lineHeight: 11,
  },
});

export default FloatingBottomNav;
