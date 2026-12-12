import { NativeTabs } from "expo-router/native-tabs";
import { usePathname, useRouter, useSegments } from "expo-router";
import React from "react";
import { Platform } from "react-native";
// Android: the same floating glass bar as web/PWA (JS tabs) instead of the
// Material bottom bar. Explicit extension: "./_layout" would resolve to this file.
import GuestGlassTabLayout from "./_layout.jsx";
import { StatusBar, View } from "react-native";
import {
  DeactivatedAccountBanner,
  GuestBottomNav,
} from "../../src/components/shared";
import { useProductTour, USER_MODES, useUserMode } from "../../src/context";
import useUnreadMessageCount from "../../src/hooks/useUnreadMessageCount";
import useActiveBookingCount from "../../src/hooks/useActiveBookingCount";
import { nativeTabIcon } from "../../src/components/shared/nativeTabIcon";

// An opaque scene keeps the iOS glass tab bar from tinting dark while a tab switches.
const TAB_SCENE_STYLE = { backgroundColor: "#FFFFFF" };

const GUEST_TOUR_ROUTES = {
  home: "/(tabs)",
  bookings: "/(tabs)/bookings",
  saved: "/(tabs)/saved",
  messages: "/(tabs)/messages",
  profile: "/(tabs)/profile",
};

const resolveGuestTab = (pathname = "") => {
  if (["/", "/index", "/(tabs)", "/(tabs)/index"].includes(pathname)) {
    return "home";
  }
  if (pathname.includes("bookings")) return "bookings";
  if (pathname.includes("saved")) return "saved";
  if (pathname.includes("messages")) return "messages";
  if (pathname.includes("profile")) return "profile";
  return "home";
};

export default function TabLayoutEntry() {
  return Platform.OS === "android" ? <GuestGlassTabLayout /> : <GuestNativeTabLayout />;
}

function GuestNativeTabLayout() {
  const pathname = usePathname();
  const router = useRouter();
  const segments = useSegments();
  const isGuestTabRoute = segments[0] === "(tabs)";
  const activeTab = resolveGuestTab(pathname);
  const { isLoading, syncMode } = useUserMode();
  const { tourRole, tourState } = useProductTour();
  const isGuestTourActive =
    tourRole === "guest" && tourState === "in_progress";
  const unreadCount = useUnreadMessageCount("GUEST", !isGuestTourActive);
  const activeBookingCount = useActiveBookingCount("GUEST", !isGuestTourActive);

  React.useEffect(() => {
    if (!isGuestTabRoute || isLoading) return;
    syncMode(USER_MODES.GUEST);
  }, [isGuestTabRoute, isLoading, syncMode]);

  const handleTourTabPress = (tabKey) => {
    const targetRoute = GUEST_TOUR_ROUTES[tabKey];
    if (targetRoute && pathname !== targetRoute) router.replace(targetRoute);
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <DeactivatedAccountBanner />
      <NativeTabs
        hidden={isGuestTourActive}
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
          <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            {...nativeTabIcon({ default: "house", selected: "house.fill" }, "home-outline", "home")}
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
        <NativeTabs.Trigger name="saved" contentStyle={TAB_SCENE_STYLE}>
          <NativeTabs.Trigger.Label>Saved</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            {...nativeTabIcon({ default: "heart", selected: "heart.fill" }, "heart-outline", "heart")}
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
        <NativeTabs.Trigger name="explore" hidden />
      </NativeTabs>
      {isGuestTourActive && (
        <GuestBottomNav
          activeTab={activeTab}
          onTabPress={handleTourTabPress}
        />
      )}
    </View>
  );
}
