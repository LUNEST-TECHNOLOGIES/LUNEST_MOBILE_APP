import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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
 * - Web/PWA: the floating bottom nav overlays the page.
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
    default: 100,
  });
}
