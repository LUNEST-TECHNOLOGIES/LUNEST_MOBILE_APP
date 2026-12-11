import React from "react";
import { Image } from "react-native";

import { TAB_ICON_DATA } from "./tabIconData";

// The original bottom-nav icons on iOS, Android, web and PWA, embedded as
// data URIs (scale 3 → 24pt) so they appear immediately. Bundled PNG requires
// were fetched from Metro in Expo Go and showed late or not at all.
const icon = (key) => ({ uri: TAB_ICON_DATA[key], scale: 3, width: 24, height: 24 });

export const TAB_ICONS = Object.fromEntries(
  Object.keys(TAB_ICON_DATA).map((key) => [key, icon(key)])
);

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
