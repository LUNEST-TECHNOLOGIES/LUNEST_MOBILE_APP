import { queryClient } from "../../lib/queryClient";
import { isDeviceOffline, subscribeConnection } from "../../services/connectionService";
/**
 * Host Dashboard Screen
 * Main screen for hosts showing overview of their listings and bookings
 * Matches Figma DASHBOARDALL design
 *
 * DATA ISOLATION: This screen fetches only the authenticated host's data
 * using host-specific endpoints that filter by user ID on the backend.
 */

import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Pressable,
    Text,
    useWindowDimensions,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useUserMode, useProductTour } from "../../context";
import { TourAnchor } from "../../components/tour";


// Dashboard Components
import {
    CreateListingFAB,
    DashboardGreeting,
    DashboardHeader,
    DashboardStatsCards,
    PerformanceChart,
    QuickActionCard,
    RecentActivitiesSection,
    YourListingsCarousel,
} from "../../components/dashboard";

// Import services
import authService from "../../services/authService";
import dashboardService from "../../services/dashboardService";
import locationService from "../../services/locationService";
import { HostDashboardSkeleton } from "../../components/skeletons";
import useFloatingButtonBottom from "../../hooks/useFloatingButtonBottom";
import ListingApprovedModal from "../../components/host/ListingApprovedModal";
import apiClient from "../../services/apiClient";

// Tell the server the host has seen the approval celebration (shown once).
const ackApprovalNotice = (listingId) => {
  if (!listingId) return;
  apiClient.post(`/v1/listings/${listingId}/approval-notice/seen`, {}, { silent: true }).catch(() => {});
};

const HostDashboardScreen = () => {
  const fabBottom = useFloatingButtonBottom();
  const { width: screenWidth } = useWindowDimensions();
  const isTablet = screenWidth >= 768;
  const router = useRouter();
  const { switchToGuest } = useUserMode();
  const { checkTourEligibility } = useProductTour();

  // Trigger host tour if user is visiting the host dashboard for the first time
  useFocusEffect(
    useCallback(() => {
      if (checkTourEligibility) {
        checkTourEligibility("host");
      }
    }, [checkTourEligibility])
  );

  // Loading and refresh state
  const savedDashboard = queryClient.getQueryData(['hostDashboardSnapshot']);
  const [loading, setLoading] = useState(!savedDashboard);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(() => new Date(queryClient.getQueryState(['hostDashboardSnapshot'])?.dataUpdatedAt || Date.now()));
  const [showingSaved, setShowingSaved] = useState(!!savedDashboard);
  const [approvedListingNotice, setApprovedListingNotice] = useState(null);

  // Dashboard data state - initialized with defaults
  const [dashboardData, setDashboardData] = useState(savedDashboard || {
    location: "Getting location...",
    notificationCount: 0,
    userName: "Host",
    plan: "Basic Plan",
    totalEarnings: 0,
    walletBalance: 0,
    pendingBalance: 0,
    pendingBalanceLabel: "Total On Hold:",
    onHoldEarnings: 0,
    onHoldCaution: 0,
    onHoldPlatformFee: 0,
    onHoldVat: 0,
    totalBookings: 0,
    totalListings: 0,
    upcomingBookings: 0,
    newMessages: 0,
    bookingsData: [],
    earningsData: [],
    yearlyBookings: [],
    yearlyEarnings: [],
    listings: [],
    recentActivities: [],
  });

  /**
   * Fetch user's current location
   */
  const fetchUserLocation = async () => {
    try {
      console.log("📍 [HostDashboard] Fetching user location...");
      const locationData =
        await locationService.getCurrentLocationWithAddress();

      if (locationData && locationData.address) {
        const displayLocation = locationService.formatLocationDisplay(
          locationData.address,
        );
        setDashboardData((prev) => ({
          ...prev,
          location: displayLocation || "Nigeria",
        }));
        console.log("✅ [HostDashboard] Location set:", displayLocation);
      } else {
        setDashboardData((prev) => ({
          ...prev,
          location: "Nigeria",
        }));
      }
    } catch (error) {
      console.log("❌ [HostDashboard] Error fetching location:", error);
      setDashboardData((prev) => ({
        ...prev,
        location: "Nigeria",
      }));
    }
  };

  /**
   * Fetch host-specific dashboard data from API
   * All data returned is unique to the authenticated host
   */
  const fetchDashboardData = async (showLoader = true) => {
    try {
      if (showLoader && !queryClient.getQueryData(['hostDashboardSnapshot'])) setLoading(true);
      if (isDeviceOffline()) {
        setError("You're offline. Showing your last saved dashboard.");
        setLoading(false);
        return;
      }
      setError(null);

      console.log(
        "📊 [HostDashboard] Fetching host-specific dashboard data...",
      );
      const result = await dashboardService.fetchHostDashboard();

      if (result.success && result.data) {
        const currentListings = Array.isArray(result.data.listingStatuses)
          ? result.data.listingStatuses
          : (Array.isArray(result.data.listings) ? result.data.listings : []);
        try {
          const user = await authService.getUserData();
          const hostId = user?._id || user?.id || user?.userId || "current";
          const storageKey = `lunest_listing_status_snapshot_${hostId}`;
          const previousRaw = await AsyncStorage.getItem(storageKey);
          const previous = previousRaw ? JSON.parse(previousRaw) : null;
          // Server flag (set when an admin approves) wins; the status snapshot is a fallback.
          const flagged = currentListings.find((listing) => listing.approvalNoticePending === true);
          const approved = flagged || currentListings.find((listing) => {
            const id = String(listing._id || listing.id || "");
            const normalizeStatus = (status) => String(status || "").trim().toUpperCase().replace(/[\s-]+/g, "_");
            const before = normalizeStatus(previous?.[id]);
            const after = normalizeStatus(listing.status);
            const wasPending = ["PENDING", "PENDING_REVIEW", "UNDER_REVIEW", "IN_REVIEW", "SUBMITTED"].includes(before);
            return id && wasPending && ["AVAILABLE", "LIVE", "ACTIVE", "APPROVED"].includes(after);
          });
          if (approved) setApprovedListingNotice({
            id: String(approved._id || approved.id),
            name: approved.propertyName || approved.propertyTitle || approved.title || "your property",
          });
          const snapshot = Object.fromEntries(currentListings.map((listing) => [String(listing._id || listing.id), String(listing.status || "").toUpperCase()]));
          await AsyncStorage.setItem(storageKey, JSON.stringify(snapshot));
        } catch (approvalTrackError) {
          console.warn("[HostDashboard] Could not track listing approval announcement:", approvalTrackError?.message);
        }
        queryClient.setQueryData(['hostDashboardSnapshot'], result.data);
        setShowingSaved(false);
        setDashboardData((prev) => ({
          ...prev,
          ...result.data,
          notificationCount:
            result.data.upcomingBookings + result.data.newMessages,
        }));
        setLastUpdated(new Date());
        console.log("✅ [HostDashboard] Dashboard data loaded successfully");
      } else {
        console.warn(
          "⚠️ [HostDashboard] Failed to fetch dashboard:",
          result.message,
        );
        setError(result.message || "Failed to load dashboard");
      }
    } catch (err) {
      console.error("❌ [HostDashboard] Error fetching dashboard:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Check authentication status on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        console.log("🔐 [HostDashboard] Checking authentication...");
        const isLoggedIn = await authService.hasLocalSession();
        console.log("🔐 [HostDashboard] Is logged in:", isLoggedIn);

        if (!isLoggedIn) {
          console.warn(
            "⚠️ [HostDashboard] User not authenticated, redirecting to login",
          );
          router.replace("/login");
          return;
        }

        setIsAuthenticated(true);
        setLoading(false);
      } catch (error) {
        console.error("❌ [HostDashboard] Auth check error:", error);
        router.replace("/login");
      }
    };

    checkAuth();
  }, []);

  // Periodic refresh for wallet balance and earnings
  useEffect(() => {
    if (!isAuthenticated) return;

    const refreshInterval = setInterval(() => {
      console.log("💰 [HostDashboard] Smart Refresh: Updating balances...");
      fetchDashboardData(false); // Refresh without showing loader
    }, 45000); // Optimized to 45 seconds to balance live data vs battery life

    return () => clearInterval(refreshInterval);
  }, [isAuthenticated]);

  // Fetch data on mount and when screen comes into focus (only if authenticated)
  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) {
        fetchDashboardData();
        fetchUserLocation();
      }
    }, [isAuthenticated]),
  );

  // The dashboard isn't a React Query query, so refetch it ourselves when the connection comes back
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let wasOffline = isDeviceOffline();
    return subscribeConnection((connection) => {
      if (wasOffline && !connection.offline) fetchDashboardData(false);
      wasOffline = connection.offline;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // Pull to refresh
  const onRefresh = () => {
    setRefreshing(true);
    fetchDashboardData(false);
  };

  const handleNotificationPress = () => {
    router.push({
      pathname: "/notifications",
      params: { userType: "HOST" },
    });
  };

  const handleUpcomingBookingsPress = () => {
    router.push("/(host-tabs)/bookings");
  };

  const handleMessagesPress = () => {
    router.push("/(host-tabs)/messages");
  };

  const handleListingPress = (listing) => {
    try {
      const images =
        listing.images && listing.images.length > 0
          ? listing.images
          : listing.image
            ? [listing.image]
            : [];

      // Get title from various possible field names
      const propertyTitle =
        listing.propertyName ||
        listing.title ||
        listing.propertyTitle ||
        "Untitled Property";
      // Get location - already formatted in dashboardService
      const propertyLocation = listing.location || "No location";
      // Get description
      const propertyDescription = listing.description || "";

      router.push({
        pathname: "/listing-preview",
        params: {
          listingId: listing.id || "unknown",
          propertyName: propertyTitle,
          title: propertyTitle,
          propertyType: listing.propertyType || "Property",
          price: (listing.price || 0).toString(),
          location: propertyLocation,
          images: JSON.stringify(images),
          discountOffer: listing.discountOffer ? JSON.stringify(listing.discountOffer) : "",
          priceLabel: "₦",
          period: listing.priceUnit || listing.pricingPeriod || "Night",
          isHost: "true",
          status: listing.status || "AVAILABLE",
          description: propertyDescription,
          bedrooms: (listing.bedrooms || 0).toString(),
          bathrooms: (listing.bathrooms || 0).toString(),
          guests: (listing.guests || 1).toString(),
          amenities: JSON.stringify(listing.amenities || []),
          regulations: JSON.stringify(listing.regulations || []),
          landmarks: JSON.stringify(listing.landmarks || []),
          rating: (listing.rating || 0).toString(),
          isVerified: (listing.isVerified || false).toString(),
          available: (listing.isAvailable !== false).toString(),
          // Additional fields for complete detail view
          houseRules: listing.houseRules || "",
          additionalRules: listing.additionalRules || "",
          features: JSON.stringify(listing.features || []),
          checkInTime: listing.checkInTime || "",
          checkOutTime: listing.checkOutTime || "",
          securityDeposit: (listing.securityDeposit || 0).toString(),
          cleaningFee: (listing.cleaningFee || 0).toString(),
          instantBooking: (listing.instantBooking || false).toString(),
          address: listing.address || "",
          city: listing.city || "",
          state: listing.state || "",
        },
      });
    } catch (error) {
      console.error("Error navigating to preview:", error);
    }
  };

  const handleViewAllListings = () => {
    router.push("/(host-tabs)/listings");
  };


  const handleActivityPress = (activity) => {
    console.log("Activity pressed:", activity.id, activity.type);
    if (activity.listingId) {
      router.push(`/(host-tabs)/listings?listingId=${activity.listingId}&highlightListing=true`);
    } else if (activity.bookingId) {
      router.push(`/(host-tabs)/bookings?bookingId=${activity.bookingId}&highlightBooking=true&hostMode=true`);
    } else {
      router.push({
        pathname: "/notifications",
        params: { userType: "HOST" },
      });
    }
  };

  const handleCreateListing = () => {
    router.push("/create-listing");
  };

  const handleLocationPress = async () => {
    console.log("Location pressed - refreshing location...");
    setDashboardData((prev) => ({ ...prev, location: "Getting location..." }));
    await fetchUserLocation();
  };

  // Show loading state
  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <HostDashboardSkeleton />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, isTablet && { alignItems: "center" }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#010135"]}
          />
        }
      >
        {/* Header with location and notifications */}
        <View style={isTablet ? styles.containerTablet : undefined}>
          <DashboardHeader
            location={dashboardData.location}
            notificationCount={dashboardData.notificationCount}
            onNotificationPress={handleNotificationPress}
            onLocationPress={handleLocationPress}
          />
        </View>

        {/* Greeting with plan badge */}
        <View style={isTablet ? styles.containerTablet : undefined}>
          <DashboardGreeting
            userName={dashboardData.userName}
            planType={dashboardData.plan}
            lastUpdated={lastUpdated}
            showingSaved={showingSaved}
          />
        </View>

        {!!error && (
          <View style={[styles.errorNotice, isTablet && styles.containerTablet]} accessibilityRole="alert">
            <Text style={styles.errorNoticeText}>{error}</Text>
            <Pressable
              onPress={() => fetchDashboardData(false)}
              style={({ pressed }) => [styles.errorNoticeButton, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityLabel="Retry loading dashboard"
            >
              <Text style={styles.errorNoticeButtonText}>Retry</Text>
            </Pressable>
          </View>
        )}

        {/* Stats Cards */}
        <View style={isTablet ? styles.containerTablet : undefined}>
          <TourAnchor id="tour-host-nav-earnings">
            <DashboardStatsCards
              totalEarnings={dashboardData.totalEarnings}
              walletBalance={dashboardData.walletBalance}
              pendingBalance={dashboardData.pendingBalance}
              pendingBalanceLabel={dashboardData.pendingBalanceLabel}
              onHoldEarnings={dashboardData.onHoldEarnings}
              onHoldCaution={dashboardData.onHoldCaution}
              onHoldPlatformFee={dashboardData.onHoldPlatformFee}
              onHoldVat={dashboardData.onHoldVat}
              totalBookings={dashboardData.totalBookings}
              totalListings={dashboardData.totalListings}
              hostRating={dashboardData.hostRating}
              hostRatingCount={dashboardData.hostRatingCount}
            />
          </TourAnchor>
        </View>

        {/* Quick Action Cards */}
        <View style={[styles.quickActionsRow, isTablet && styles.containerTablet]}>
          <QuickActionCard
            label="Upcoming Bookings"
            count={dashboardData.upcomingBookings || 0}
            variant="blue"
            onPress={handleUpcomingBookingsPress}
          />
          <QuickActionCard
            label="New Messages"
            count={dashboardData.newMessages || 0}
            variant="orange"
            onPress={handleMessagesPress}
          />
        </View>

        {/* Performance Charts */}
        <View style={isTablet ? styles.containerTablet : undefined}>
          <PerformanceChart
            bookingsData={dashboardData.bookingsData}
            earningsData={dashboardData.earningsData}
            yearlyBookings={dashboardData.yearlyBookings}
            yearlyEarnings={dashboardData.yearlyEarnings}
            years={dashboardData.years}
            days={dashboardData.weeklyDays}
          />
        </View>

        {/* Your Listings Carousel */}
        <View style={isTablet ? styles.containerTablet : undefined}>
          <YourListingsCarousel
            listings={dashboardData.listings}
            onListingPress={handleListingPress}
            onViewAllPress={handleViewAllListings}
            onCreateListingPress={handleCreateListing}
          />
        </View>

        {/* Recent Activities */}
        <View style={isTablet ? styles.containerTablet : undefined}>
          <RecentActivitiesSection
            activities={dashboardData.recentActivities}
            onActivityPress={handleActivityPress}
          />
        </View>

        {/* Bottom spacer for FAB */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Floating Action Button */}
      <TourAnchor id="tour-host-create-listing" style={[styles.fabAnchor, { bottom: fabBottom }]}>
        <CreateListingFAB onPress={handleCreateListing} style={styles.fabInAnchor} />
      </TourAnchor>
      <ListingApprovedModal
        visible={!!approvedListingNotice}
        propertyName={approvedListingNotice?.name}
        onClose={() => {
          ackApprovalNotice(approvedListingNotice?.id);
          setApprovedListingNotice(null);
        }}
        onViewLiveListing={() => {
          const listingId = approvedListingNotice?.id;
          ackApprovalNotice(listingId);
          setApprovedListingNotice(null);
          if (listingId) router.push({ pathname: "/listing-preview", params: { listingId } });
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  errorNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 20,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
  },
  errorNoticeText: { flex: 1, fontSize: 13, lineHeight: 18, color: "#9A3412" },
  errorNoticeButton: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: "#010135",
    justifyContent: "center",
  },
  errorNoticeButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  fabAnchor: {
    position: "absolute",
    right: 20,
  },
  fabInAnchor: {
    position: "relative",
    bottom: 0,
    right: 0,
  },
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  containerTablet: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 16,
    paddingBottom: 110,
    gap: 24,
  },
  quickActionsRow: {
    flexDirection: "row",
    paddingHorizontal: 20,
    gap: 12,
  },
  bottomSpacer: {
    height: 60,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    fontSize: 14,

    color: "#6D6D6D",
    marginTop: 12,
  },
});

export default HostDashboardScreen;
