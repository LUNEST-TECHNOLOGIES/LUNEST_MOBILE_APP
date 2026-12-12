import AsyncStorage from "@react-native-async-storage/async-storage";
import { Linking, Platform } from "react-native";

// Per-type notification preferences (Profile > Notification Settings), kept on
// the device, plus the device's own notification permission.
// notificationService.showPushNotification checks `isEnabled(category)` before
// showing a device notification, so a switched-off type never appears.

const STORAGE_KEY = "lunest_notification_prefs_v1";

export const NOTIFICATION_GROUPS = [
  {
    key: "bookings",
    title: "Bookings",
    items: [
      { key: "bookingConfirmation", label: "Booking Confirmation" },
      { key: "paymentReceipts", label: "Payment Receipts" },
      { key: "checkInOutReminders", label: "Check-in/Check-out Reminders" },
      { key: "cancellationsOrChanges", label: "Cancellations or Changes" },
    ],
  },
  {
    key: "messages",
    title: "Messages",
    items: [
      { key: "newMessages", label: "New Messages" },
      { key: "supportReplies", label: "Support Replies" },
    ],
  },
  {
    key: "hosting",
    title: "Hosting",
    items: [
      { key: "bookingRequests", label: "New Booking Requests" },
      { key: "payouts", label: "Payouts & Withdrawals" },
      { key: "listingUpdates", label: "Listing Reviews & Updates" },
    ],
  },
  {
    key: "offers",
    title: "Offers & Rewards",
    items: [
      { key: "promotions", label: "Promotions & Discounts" },
      { key: "referralRewards", label: "Referral Rewards" },
    ],
  },
  {
    key: "account",
    title: "Apps & Accounts",
    items: [
      { key: "securityAlerts", label: "Security Alerts" },
      { key: "passwordChanges", label: "Password Changes" },
      { key: "appTips", label: "New features & App Tips" },
    ],
  },
];

const ALL_KEYS = NOTIFICATION_GROUPS.flatMap((g) => g.items.map((i) => i.key));
const DEFAULTS = Object.fromEntries(ALL_KEYS.map((k) => [k, true]));

let cache = null;
const listeners = new Set();

export async function getPreferences() {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    cache = { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache;
}

export async function setPreferences(next) {
  cache = { ...(await getPreferences()), ...next };
  listeners.forEach((fn) => fn(cache));
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(cache)).catch(() => {});
  return cache;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Should a notification of this type be shown? Unknown/absent types are allowed. */
export async function isEnabled(category) {
  if (!category) return true;
  const prefs = await getPreferences();
  return prefs[category] !== false;
}

// ---- Device permission ----

const loadNotifications = () => {
  try {
    return require("expo-notifications");
  } catch {
    return null;
  }
};

/** "granted" | "denied" | "undetermined" | "unsupported" */
export async function getDevicePermission() {
  if (Platform.OS === "web") {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    const p = window.Notification.permission;
    return p === "default" ? "undetermined" : p;
  }
  const N = loadNotifications();
  if (!N) return "unsupported";
  try {
    const { status } = await N.getPermissionsAsync();
    return status;
  } catch {
    return "undetermined";
  }
}

/**
 * Ask for notification permission. If the user already refused, the system
 * will not ask again, so open the app's settings page instead.
 */
export async function requestDevicePermission() {
  const current = await getDevicePermission();
  if (current === "granted" || current === "unsupported") return current;
  if (current === "denied") {
    await openDeviceSettings();
    return current;
  }
  if (Platform.OS === "web") {
    try {
      const p = await window.Notification.requestPermission();
      return p === "default" ? "undetermined" : p;
    } catch {
      return "denied";
    }
  }
  const N = loadNotifications();
  try {
    const { status } = await N.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    return status;
  } catch {
    return "undetermined";
  }
}

export async function openDeviceSettings() {
  if (Platform.OS === "web") return;
  try {
    await Linking.openSettings();
  } catch {}
}
