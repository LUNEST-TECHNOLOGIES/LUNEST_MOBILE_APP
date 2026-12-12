import { NativeTabs } from "expo-router/native-tabs";
import { useRouter, useSegments } from "expo-router";
import React from "react";
import { Platform } from "react-native";
// Android: the same floating glass bar as web/PWA (JS tabs) instead of the
// Material bottom bar. Explicit extension: "./_layout" would resolve to this file.
import HostGlassTabLayout from "./_layout.jsx";
import { ActivityIndicator, StatusBar, View } from "react-native";
import {
  DeactivatedAccountBanner,
  HostBottomNav,
} from "../../src/components/shared";
import { useProductTour, USER_MODES, useUserMode } from "../../src/context";
import useUnreadMessageCount from "../../src/hooks/useUnreadMessageCount";
import useActiveBookingCount from "../../src/hooks/useActiveBookingCount";
import { nativeTabIcon } from "../../src/components/shared/nativeTabIcon";

// An opaque scene keeps the iOS glass tab bar from tinting dark while a tab switches.
const TAB_SCENE_STYLE = { backgroundColor: "#FFFFFF" };

export default function TabLayoutEntry() {
  return Platform.OS === "android" ? <HostGlassTabLayout /> : <HostNativeTabLayout />;
}

function HostNativeTabLayout() {
  const router = useRouter();
  const segments = useSegments();
  const isHostTabRoute = segments[0] === "(host-tabs)";
  const { currentMode, isHost, isLoading, isSwitching, syncMode } =
    useUserMode();
  const { tourRole, tourState } = useProductTour();
  const isHostTourActive = tourRole === "host" && tourState === "in_progress";
  const unreadCount = useUnreadMessageCount("HOST", !isHostTourActive);
  const activeBookingCount = useActiveBookingCount("HOST", !isHostTourActive);

  React.useEffect(() => {
    if (!isHostTabRoute || isLoading) return;
    if (!isHost) {
      syncMode(USER_MODES.GUEST);
      router.replace("/(tabs)");
      return;
    }
    syncMode(USER_MODES.HOST);
  }, [
    isHostTabRoute,
    currentMode,
    isHost,
    isLoading,
    isSwitching,
    router,
    syncMode,
  ]);

  const handleTourTabPress = (tabKey) => {
    const routeByTab = {
      dashboard: "/(host-tabs)",
      bookings: "/(host-tabs)/bookings",
      listings: "/(host-tabs)/listings",
      messages: "/(host-tabs)/messages",
      profile: "/(host-tabs)/profile",
    };
    const targetRoute = routeByTab[tabKey];
    if (targetRoute) router.replace(targetRoute);
  };

  if (isLoading || !isHost) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#FFFFFF",
        }}
      >
        <ActivityIndicator
          color="#276EE4"
          accessibilityLabel="Checking host access"
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <DeactivatedAccountBanner />
      <NativeTabs
        hidden={isHostTourActive}
        disableHiddenAnimation
        tabBarRespectsIMEInsets
        minimizeBehavior="onScrollDown"
        tintColor="#192DFF"
        indicatorColor="#DCE4FF"
        labelVisibilityMode="labeled"
        iconColor={{ default: "#64748B", selected: "#192DFF" }}
        labelStyle={{
          default: { color: "#64748B" },
          selected: { color: "#192DFF", fontWeight: "600" },
        }}
      >
        <NativeTabs.Trigger name="index" contentStyle={TAB_SCENE_STYLE}>
          <NativeTabs.Trigger.Label>Dashboard</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            {...nativeTabIcon({ default: "square.grid.2x2", selected: "square.grid.2x2.fill" }, "view-dashboard-outline", "view-dashboard")}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="bookings" contentStyle={TAB_SCENE_STYLE}>
          <NativeTabs.Trigger.Label>Bookings</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            {...nativeTabIcon("calendar", "calendar-month-outline", "calendar-month")}
          />
          {activeBookingCount > 0 && (
            <NativeTabs.Trigger.Badge>
              {activeBookingCount > 99 ? "99+" : String(activeBookingCount)}
            </NativeTabs.Trigger.Badge>
          )}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="listings" contentStyle={TAB_SCENE_STYLE}>
          <NativeTabs.Trigger.Label>Listings</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            {...nativeTabIcon({ default: "building.2", selected: "building.2.fill" }, "home-city-outline", "home-city")}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="messages" contentStyle={TAB_SCENE_STYLE}>
          <NativeTabs.Trigger.Label>Messages</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            {...nativeTabIcon({ default: "bubble.left.and.bubble.right", selected: "bubble.left.and.bubble.right.fill" }, "message-text-outline", "message-text")}
          />
          {unreadCount > 0 && (
            <NativeTabs.Trigger.Badge>
              {unreadCount > 99 ? "99+" : String(unreadCount)}
            </NativeTabs.Trigger.Badge>
          )}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profile" contentStyle={TAB_SCENE_STYLE}>
          <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            {...nativeTabIcon({ default: "person.crop.circle", selected: "person.crop.circle.fill" }, "account-circle-outline", "account-circle")}
          />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="calendar" hidden />
        <NativeTabs.Trigger name="earnings" hidden />
      </NativeTabs>
      {isHostTourActive && (
        <HostBottomNav onTabPress={handleTourTabPress} />
      )}
    </View>
  );
}
