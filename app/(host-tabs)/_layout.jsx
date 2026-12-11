import { Tabs, useRouter, useSegments } from "expo-router";
import React from "react";
import { ActivityIndicator, Platform, StatusBar, useWindowDimensions, View } from "react-native";
import {
    DeactivatedAccountBanner,
    HostBottomNav,
} from "../../src/components/shared";
import { USER_MODES, useUserMode } from "../../src/context";

/**
 * Host Tabs Layout
 * Tab navigation for host mode - Dashboard, Listings, Calendar, Earnings, Profile
 *
 * NOTE: Swipe gestures are disabled to prevent accidental navigation.
 * Users must use the Switch to Host/Guest button on Profile to change modes.
 */
export default function HostTabLayout() {
  const { width } = useWindowDimensions();
  const webRailWidth = Platform.OS === "web" && width >= 1024
    ? (width < 1280 ? 76 : 232)
    : 0;
  const router = useRouter();
  const segments = useSegments();
  const isHostTabRoute = segments[0] === "(host-tabs)";
  const { currentMode, isHost, isLoading, isSwitching, syncMode } =
    useUserMode();

  React.useEffect(() => {
    if (!isHostTabRoute || isLoading) return;
    if (!isHost) {
      syncMode(USER_MODES.GUEST);
      router.replace("/(tabs)");
      return;
    }
    syncMode(USER_MODES.HOST);
  }, [isHostTabRoute, currentMode, isHost, isLoading, isSwitching, router, syncMode]);

  if (isLoading || !isHost) {
    return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" }}><ActivityIndicator color="#276EE4" accessibilityLabel="Checking host access" /></View>;
  }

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
        <Tabs.Screen name="index" options={{ title: "Dashboard" }} />
        <Tabs.Screen name="bookings" options={{ title: "Bookings" }} />
        <Tabs.Screen name="listings" options={{ title: "Listings" }} />
        <Tabs.Screen name="calendar" options={{ title: "Calendar", href: null }} />
        <Tabs.Screen name="messages" options={{ title: "Messages" }} />
        <Tabs.Screen name="earnings" options={{ title: "Earnings", href: null }} />
        <Tabs.Screen name="profile" options={{ title: "Profile" }} />
      </Tabs>
      <HostBottomNav />
    </View>
  );
}
