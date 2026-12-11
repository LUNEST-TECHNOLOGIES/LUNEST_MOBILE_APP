import { Tabs, usePathname, useRouter, useSegments } from "expo-router";
import React from "react";
import { Platform, StatusBar, useWindowDimensions, View } from "react-native";
import {
    DeactivatedAccountBanner,
    GuestBottomNav,
} from "../../src/components/shared";
import { USER_MODES, useUserMode } from "../../src/context";

/**
 * Guest Tabs Layout
 * Tab navigation for guest mode - Home, Bookings, Saved, Messages, Profile
 *
 * NOTE: Swipe gestures are disabled to prevent accidental navigation.
 * Users must use the Switch to Host button on Profile to change modes.
 */
export default function TabLayout() {
  const { width } = useWindowDimensions();
  const webRailWidth = Platform.OS === "web" && width >= 1024
    ? (width < 1280 ? 76 : 232)
    : 0;
  const router = useRouter();
  const pathname = usePathname();
  const segments = useSegments();
  const isGuestTabRoute = segments[0] === "(tabs)";
  const { currentMode, isLoading, isSwitching, syncMode } = useUserMode();
  const activeTab = pathname?.includes("bookings")
    ? "bookings"
    : pathname?.includes("saved")
      ? "saved"
      : pathname?.includes("messages")
        ? "messages"
        : pathname?.includes("profile")
          ? "profile"
          : "home";

  React.useEffect(() => {
    if (!isGuestTabRoute || isLoading) return;
    syncMode(USER_MODES.GUEST);
  }, [isGuestTabRoute, currentMode, isLoading, isSwitching, syncMode]);

  const handleTabPress = (tabKey) => {
    const targetRoute =
      tabKey === "home"
        ? "/(tabs)"
        : tabKey === "bookings"
          ? "/(tabs)/bookings"
          : tabKey === "saved"
            ? "/(tabs)/saved"
            : tabKey === "messages"
              ? "/(tabs)/messages"
              : tabKey === "profile"
                ? "/(tabs)/profile"
                : null;

    if (targetRoute && pathname !== targetRoute) {
      router.replace(targetRoute);
    }
  };

  return (
    <View style={{ flex: 1, paddingLeft: webRailWidth, backgroundColor: "#FFFFFF" }}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      {/* Deactivated Account Banner - shows when account is deactivated */}
      <DeactivatedAccountBanner />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: { display: "none" },
          sceneStyle: { backgroundColor: "#FFFFFF" },
          contentStyle: { backgroundColor: "#FFFFFF" },
          // Disable swipe gestures on iOS to prevent accidental navigation
          ...(Platform.OS === "ios" && { swipeEnabled: false }),
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Home" }} />
        <Tabs.Screen name="bookings" options={{ title: "Bookings" }} />
        {/* Explore tab is hidden from navigation (href: null) - placeholder for future use */}
        <Tabs.Screen name="explore" options={{ href: null }} />
        <Tabs.Screen name="saved" options={{ title: "Saved" }} />
        <Tabs.Screen name="messages" options={{ title: "Messages" }} />
        <Tabs.Screen name="profile" options={{ title: "Profile" }} />
      </Tabs>
      <GuestBottomNav activeTab={activeTab} onTabPress={handleTabPress} />
    </View>
  );
}
