import { makeNavIcon } from "./tabIcons";
import FloatingBottomNav from "./FloatingBottomNav";

const HOST_TABS = [
  {
    key: "dashboard",
    label: "Dashboard",
    Icon: makeNavIcon("view-dashboard-outline", "view-dashboard"),
    route: "/(host-tabs)",
    anchorId: "tour-host-nav-dashboard",
  },
  {
    key: "bookings",
    label: "Bookings",
    Icon: makeNavIcon("calendar-month-outline", "calendar-month"),
    route: "/(host-tabs)/bookings",
    anchorId: "tour-host-nav-bookings",
  },
  {
    key: "listings",
    label: "Listings",
    Icon: makeNavIcon("home-city-outline", "home-city"),
    route: "/(host-tabs)/listings",
    anchorId: "tour-host-nav-listings",
  },
  {
    key: "messages",
    label: "Messages",
    Icon: makeNavIcon("message-text-outline", "message-text"),
    route: "/(host-tabs)/messages",
  },
  {
    key: "profile",
    label: "Profile",
    Icon: makeNavIcon("account-circle-outline", "account-circle"),
    route: "/(host-tabs)/profile",
    anchorId: "tour-host-nav-profile",
  },
];

const resolveHostTab = (current = "") => {
  if (
    current === "/(host-tabs)" ||
    current === "/(host-tabs)/index" ||
    current.endsWith("/index")
  ) {
    return "dashboard";
  }
  if (current.includes("bookings")) return "bookings";
  if (current.includes("listings")) return "listings";
  if (current.includes("calendar")) return "listings";
  if (current.includes("messages")) return "messages";
  if (current.includes("profile")) return "profile";
  return "dashboard";
};

const HostBottomNav = ({ activeTab, onTabPress }) => (
  <FloatingBottomNav
    tabs={HOST_TABS}
    role="host"
    activeTab={activeTab}
    onTabPress={onTabPress}
    resolveActiveTab={resolveHostTab}
  />
);

export default HostBottomNav;
