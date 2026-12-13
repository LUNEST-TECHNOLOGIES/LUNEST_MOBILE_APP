import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Web/PWA phone nav: distance from the screen bottom, and roughly how tall the pill is.
// Kept here so floating buttons can sit just above the nav on any device.
export const WEB_NAV_BOTTOM = "max(12px, calc(env(safe-area-inset-bottom, 0px) + 2px))";
const WEB_NAV_HEIGHT = 66;

const IOS_TAB_BAR = 49;
const IOS_HOME_INDICATOR_MAX = 34;

/**
 * Distance from the bottom of a host tab screen to a floating button
 * (e.g. "Create Listing"), so it sits just above the tab bar on every platform.
 *
 * - Android: native tabs sit BELOW the screen, so the screen already ends above them.
 * - iOS: the tab bar floats OVER the content. On the first frame the bottom inset is
 *   only the home indicator (34); once the native tab bar mounts it adds its own
 *   height to the inset (83). Counting the bar only when the inset doesn't already
 *   include it keeps the button in the same place on both frames (no jump).
 * - Web/PWA: the floating bottom nav overlays the page; the button sits a gap above its top edge.
 */
export default function useFloatingButtonBottom(gap = 12) {
  const insets = useSafeAreaInsets();
  const iosTabArea =
    insets.bottom > IOS_HOME_INDICATOR_MAX
      ? insets.bottom // already includes the tab bar
      : insets.bottom + IOS_TAB_BAR;
  return Platform.select({
    android: Math.max(8, gap - 2), // sits just above the native tab bar
    ios: iosTabArea + gap,
    default: `calc(${WEB_NAV_BOTTOM} + ${WEB_NAV_HEIGHT + gap}px)`,
  });
}
