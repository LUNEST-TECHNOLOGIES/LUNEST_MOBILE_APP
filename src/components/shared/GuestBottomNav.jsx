import { makeNavIcon } from "./tabIcons";
import FloatingBottomNav from "./FloatingBottomNav";

const TABS = [
  { key: "home", label: "Home", Icon: makeNavIcon("home-outline", "home"), route: "/(tabs)" },
  {
    key: "bookings",
    label: "Bookings",
    Icon: makeNavIcon("calendar-month-outline", "calendar-month"),
    route: "/(tabs)/bookings",
    anchorId: "tour-guest-nav-bookings",
  },
  {
    key: "saved",
    label: "Saved",
    Icon: makeNavIcon("heart-outline", "heart"),
    route: "/(tabs)/saved",
    anchorId: "tour-guest-nav-saved",
  },
  {
    key: "messages",
    label: "Messages",
    Icon: makeNavIcon("message-text-outline", "message-text"),
    route: "/(tabs)/messages",
  },
  {
    key: "profile",
    label: "Profile",
    Icon: makeNavIcon("account-circle-outline", "account-circle"),
    route: "/(tabs)/profile",
    anchorId: "tour-guest-nav-profile",
  },
];

const resolveGuestTab = (current) => {
  if (
    current === "/" ||
    current === "/index" ||
    current === "/(tabs)" ||
    current === "/(tabs)/index"
  ) {
    return "home";
  }
  if (current.includes("bookings")) return "bookings";
  if (current.includes("saved")) return "saved";
  if (current.includes("messages")) return "messages";
  if (current.includes("profile")) return "profile";
  return "home";
};

const GuestBottomNav = ({ activeTab, onTabPress }) => (
  <FloatingBottomNav
    tabs={TABS}
    role="guest"
    activeTab={activeTab}
    onTabPress={onTabPress}
    resolveActiveTab={resolveGuestTab}
  />
);

export default GuestBottomNav;
