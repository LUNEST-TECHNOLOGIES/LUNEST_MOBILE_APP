import { BlurView } from "expo-blur";
import { Image } from "expo-image";
import { usePathname, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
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
import configService from "../../services/configService";
import profileService from "../../services/profileService";
import messageService from "../../services/messageService";
import { resolveImageUrlSync } from "../../utils/imageUtils";

// Import custom SVG icons
import TaskSquareIcon from "../../assets/icons/bottom_nav/vuesax/outline/task-square.svg";
import BookingsIcon from "../../assets/icons/navbar/BookingsIcon.svg";
import DashboardIcon from "../../assets/icons/navbar/DashboardIcon.svg";
import MessagesIcon from "../../assets/icons/navbar/MessagesIcon.svg";
import ProfileIcon from "../../assets/icons/navbar/ProfileIcon.svg";
import { TourAnchor } from "../tour";

/**
 * HostBottomNav Component
 * Floating pill-shaped bottom navigation bar for host/landlord users
 * - 5 tabs: Dashboard, Bookings, Listings, Messages, Profile
 * - Floating inset pill with fully rounded edges
 * - Rounded capsule behind active icon & label using LUNEST theme colours (#192DFF)
 * - Subtle border, soft shadow, and background blur
 * - Responsive across all screen sizes and respects safe area
 */

const HOST_TABS = [
  {
    key: "dashboard",
    label: "Dashboard",
    Icon: DashboardIcon,
    route: "/(host-tabs)",
  },
  {
    key: "bookings",
    label: "Bookings",
    Icon: BookingsIcon,
    route: "/(host-tabs)/bookings",
  },
  {
    key: "listings",
    label: "Listings",
    Icon: TaskSquareIcon,
    route: "/(host-tabs)/listings",
  },
  {
    key: "messages",
    label: "Messages",
    Icon: MessagesIcon,
    route: "/(host-tabs)/messages",
  },
  {
    key: "profile",
    label: "Profile",
    Icon: ProfileIcon,
    route: "/(host-tabs)/profile",
  },
];

const HostBottomNav = ({ activeTab: propActiveTab, onTabPress: propOnTabPress }) => {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();

  // Profile avatar state
  const [profileAvatarUri, setProfileAvatarUri] = useState(null);
  const [resolvedAvatarUri, setResolvedAvatarUri] = useState(null);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const pressScales = useRef(
    Object.fromEntries(HOST_TABS.map((tab) => [tab.key, new Animated.Value(1)])),
  ).current;

  // Poll unread messages count silently for host
  useEffect(() => {
    let isMounted = true;
    const fetchUnread = async () => {
      try {
        const conversations = await messageService.getConversations();
        if (isMounted && Array.isArray(conversations)) {
          const total = conversations.reduce((acc, c) => acc + (c.unreadCount?.host || 0), 0);
          setUnreadMessagesCount(total);
        }
      } catch (err) {
        // silent
      }
    };

    fetchUnread();
    const interval = setInterval(fetchUnread, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [pathname]);

  // Load profile avatar on mount and listen for changes
  useEffect(() => {
    loadProfileAvatar();

    // Subscribe to profile changes
    const unsubscribe = profileService.addListener((profileData) => {
      if (profileData?.avatarUri !== undefined) {
        setProfileAvatarUri(profileData.avatarUri);
      }
    });

    return () => unsubscribe();
  }, []);

  // Resolve avatar URI with base URL
  useEffect(() => {
    const resolveAvatar = async () => {
      if (!profileAvatarUri) {
        setResolvedAvatarUri(null);
        return;
      }

      // If already a full URL or blob, use as-is
      if (profileAvatarUri.startsWith("http") || profileAvatarUri.startsWith("blob:")) {
        setResolvedAvatarUri(profileAvatarUri);
        return;
      }
      
      // Resolve relative path with base URL
      try {
        const baseUrl = await configService.getBaseURL();
        const resolved = resolveImageUrlSync(profileAvatarUri, baseUrl);
        console.log("[HostBottomNav] Resolved avatar:", { original: profileAvatarUri, resolved });
        setResolvedAvatarUri(resolved);
      } catch (error) {
        console.error("[HostBottomNav] Error resolving avatar:", error);
        setResolvedAvatarUri(profileAvatarUri);
      }
    };
    
    resolveAvatar();
  }, [profileAvatarUri]);

  // Reload avatar when navigating back to profile tab
  useEffect(() => {
    if (pathname && pathname.includes("profile")) {
      loadProfileAvatar();
    }
  }, [pathname]);

  const loadProfileAvatar = async () => {
    try {
      const avatarUri = await profileService.getAvatarUri();
      setProfileAvatarUri(avatarUri);
    } catch (error) {
      console.error("Error loading profile avatar:", error);
    }
  };

  // Determine active tab based on current route
  const getActiveTab = () => {
    if (propActiveTab) return propActiveTab;
    const current = pathname || "";
    if (
      current === "/(host-tabs)" ||
      current === "/(host-tabs)/index" ||
      current.endsWith("/index")
    ) {
      return "dashboard";
    }
    if (current.includes("bookings")) return "bookings";
    if (current.includes("listings")) return "listings";
    if (current.includes("calendar")) return "calendar";
    if (current.includes("earnings")) return "earnings";
    if (current.includes("messages")) return "messages";
    if (current.includes("profile")) return "profile";
    return "dashboard";
  };

  const activeTab = getActiveTab();

  // Handle tab press navigation
  const handleTabPress = (tab) => {
    if (propOnTabPress) {
      propOnTabPress(tab.key);
      return;
    }
    if (activeTab !== tab.key) {
      router.replace(tab.route);
    }
  };

  // Responsive sizes based on screen dimensions
  const isTablet = screenWidth >= 768;
  const isSmallScreen = screenWidth < 380;
  const isShortScreen = screenHeight < 700;

  // Sleek, compact icon size so labels have maximum space and visual balance
  const iconSize = isSmallScreen ? 16 : isTablet ? 22 : isShortScreen ? 17 : 18;
  const fontSize = isSmallScreen ? 8.5 : isTablet ? 11 : isShortScreen ? 9 : 9.5;
  const gapSize = 2;

  // Safe bottom offset for floating pill
  const floatingBottom = Platform.select({
    ios: Math.max(insets.bottom, 12) + 4,
    android: Math.max(insets.bottom, 8) + 6,
    web: 16,
    default: 14,
  });

  return (
    <View
      style={[
        styles.floatingWrapper,
        {
          bottom: floatingBottom,
        },
      ]}
      pointerEvents="box-none"
    >
      <View style={[styles.pillContainer, isTablet && styles.pillContainerTablet]}>
        {/* iOS 26 Liquid Glass: ultra-thin material blur */}
        <BlurView
          intensity={Platform.OS === "ios" ? 96 : 90}
          tint={Platform.OS === "ios" ? "systemUltraThinMaterial" : "light"}
          style={[StyleSheet.absoluteFill, { borderRadius: 36 }]}
        />
        {/* Translucent glass overlay */}
        <View style={[StyleSheet.absoluteFill, styles.bgOverlay]} />
        {/* Specular top highlight (liquid glass glint) */}
        <View style={styles.specularHighlight} pointerEvents="none" />

        {/* Navigation Tabs Row */}
        <View style={styles.tabsRow}>
          {HOST_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const IconComponent = tab.Icon;
            const iconColor = isActive ? "#192DFF" : "#8A8A9A";
            const textColor = isActive ? "#192DFF" : "#8A8A9A";
            const isProfileTab = tab.key === "profile";

            const anchorId =
              tab.key === "dashboard"
                ? "tour-host-nav-dashboard"
                : tab.key === "bookings"
                ? "tour-host-nav-bookings"
                : tab.key === "listings"
                ? "tour-host-nav-listings"
                : tab.key === "profile"
                ? "tour-host-nav-profile"
                : null;

            const tabElement = (
              <Pressable
                key={tab.key}
                style={styles.tab}
                onPress={() => handleTabPress(tab)}
                onPressIn={() => Animated.spring(pressScales[tab.key], { toValue: 0.94, useNativeDriver: true, speed: 28, bounciness: 5 }).start()}
                onPressOut={() => Animated.spring(pressScales[tab.key], { toValue: 1, useNativeDriver: true, speed: 22, bounciness: 6 }).start()}
                hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
              >
                {({ pressed }) => (
                  <Animated.View
                    style={[
                      styles.capsule,
                      isActive && styles.capsuleActive,
                      pressed && styles.pressed,
                      { transform: [{ scale: pressScales[tab.key] }] },
                    ]}
                  >
                    {/* Glass capsule inner specular highlight */}
                    {isActive && <View style={styles.capsuleSpecular} pointerEvents="none" />}
                    {/* Tab Icon */}
                    {isProfileTab && resolvedAvatarUri ? (
                      <View
                        style={[
                          styles.profileImageContainer,
                          { width: iconSize + 2, height: iconSize + 2 },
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
                        />
                        {tab.key === "messages" && unreadMessagesCount > 0 && (
                          <View style={styles.unreadBadge}>
                            <Text style={styles.unreadBadgeText}>
                              {unreadMessagesCount > 99 ? "99+" : unreadMessagesCount}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    {/* Label beneath every icon - guaranteed 100% showing without abbreviation */}
                    <Text
                      style={[
                        styles.label,
                        {
                          fontSize,
                          color: textColor,
                          fontWeight: isActive ? "600" : "500",
                          marginTop: gapSize,
                        },
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit={true}
                      minimumFontScale={0.75}
                    >
                      {tab.label}
                    </Text>
                  </Animated.View>
                )}
              </Pressable>
            );

            if (anchorId) {
              return (
                <TourAnchor key={tab.key} id={anchorId} style={{ flex: 1 }}>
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
  pillContainer: {
    width: "100%",
    maxWidth: 440,
    borderRadius: 36,
    overflow: "hidden",
    borderWidth: 1,
    // iOS 26 Liquid Glass: white specular border
    borderColor: Platform.OS === "ios"
      ? "rgba(255, 255, 255, 0.52)"
      : "rgba(255, 255, 255, 0.38)",
    paddingVertical: 4,
    paddingHorizontal: 4,
    backgroundColor: Platform.OS === "ios"
      ? "rgba(255, 255, 255, 0.0)"
      : "rgba(255, 255, 255, 0.92)",
    shadowColor: "#1a1f5a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 12,
    ...(Platform.OS === "web" && {
      backdropFilter: "blur(28px) saturate(180%)",
      WebkitBackdropFilter: "blur(28px) saturate(180%)",
      WebkitMaskImage: "-webkit-radial-gradient(white, black)",
      backgroundColor: "rgba(255, 255, 255, 0.72)",
    }),
  },
  pillContainerTablet: {
    maxWidth: 540,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  bgOverlay: {
    borderRadius: 36,
    backgroundColor: Platform.OS === "ios"
      ? "rgba(255, 255, 255, 0.0)"
      : "rgba(255, 255, 255, 0.82)",
  },
  specularHighlight: {
    position: "absolute",
    top: 2,
    left: 20,
    right: 20,
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.72)",
    borderRadius: 1,
    zIndex: 5,
  },
  tabsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 1,
  },
  capsule: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRadius: 18,
    width: "100%",
    minHeight: 42,
    borderWidth: 1,
    borderColor: "transparent",
    backgroundColor: "transparent",
  },
  capsuleActive: {
    backgroundColor: Platform.OS === "ios"
      ? "rgba(255, 255, 255, 0.40)"
      : "rgba(25, 45, 255, 0.09)",
    borderColor: Platform.OS === "ios"
      ? "rgba(255, 255, 255, 0.60)"
      : "rgba(25, 45, 255, 0.16)",
  },
  capsuleSpecular: {
    position: "absolute",
    top: 2,
    left: "15%",
    right: "15%",
    height: 0.75,
    backgroundColor: "rgba(255, 255, 255, 0.72)",
    borderRadius: 1,
    zIndex: 2,
  },
  pressed: {
    opacity: 0.7,
  },
  label: {
    textAlign: "center",
    letterSpacing: -0.25,
  },
  profileImageContainer: {
    borderRadius: 50,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  profileImageActive: {
    borderColor: "#192DFF",
    borderWidth: 1.5,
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
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 3,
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

export default HostBottomNav;
