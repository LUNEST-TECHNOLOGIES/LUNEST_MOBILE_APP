import React from "react";
import { Image } from "react-native";

import { TAB_ICON_DATA } from "./tabIconData";

// One rounded icon set (Ionicons) for the bottom navigation on iOS, Android,
// web and PWA. Embedded as data URIs (scale 3 → 24pt) so the icons appear
// immediately — bundled PNGs were fetched from Metro in Expo Go and showed late.
const icon = (key) => ({ uri: TAB_ICON_DATA[key], scale: 3, width: 24, height: 24 });

// Keys kept from the previous MaterialCommunityIcons set so call sites don't change.
export const TAB_ICONS = {
  "view-dashboard": icon("dashboard"),
  "view-dashboard-outline": icon("dashboard-outline"),
  "calendar-month": icon("bookings"),
  "calendar-month-outline": icon("bookings-outline"),
  "home-city": icon("listings"),
  "home-city-outline": icon("listings-outline"),
  "message-text": icon("messages"),
  "message-text-outline": icon("messages-outline"),
  "account-circle": icon("profile"),
  "account-circle-outline": icon("profile-outline"),
  home: icon("home"),
  "home-outline": icon("home-outline"),
  heart: icon("saved"),
  "heart-outline": icon("saved-outline"),
};

/** Icon component for FloatingBottomNav (web/PWA): same PNGs, tinted with the tab colour. */
export const makeNavIcon = (outline, filled) => {
  const NavIcon = ({ width = 22, height = 22, color = "#64748B", active = false }) => (
    <Image
      source={TAB_ICONS[active ? filled : outline]}
      style={{ width, height, tintColor: color }}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
  );
  NavIcon.displayName = `NavIcon(${outline})`;
  return NavIcon;
};
