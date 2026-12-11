/**
 * Bookings Screen
 * Shows the authenticated user's own bookings with support for notification navigation
 *
 * DATA ISOLATION: Uses /guest-bookings endpoint which filters by the authenticated user's ID
 * ENHANCED: Supports highlighting specific bookings from notifications
 */

import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
    Alert,
    AppState,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import useCachedFetch from "../../hooks/useCachedFetch";


import ToastNotification, { TOAST_TYPE } from "../../components/common/ToastNotification";
import authService from "../../services/authService";

// Import booking components
import {
    BookingCard,
    BookingsHeader,
    BookingSkeleton,
    EmptyBookingState,
} from "../../components/booking";

// Import Host Profile Modal
import HostProfileModal from "../../components/modals/HostProfileModal";

// Import Booking Action Modal
import BookingActionModal, { BOOKING_ACTION } from "../../components/modals/BookingActionModal";

// Import booking service for API calls
import bookingService from "../../services/bookingService";
import configService from "../../services/configService";
import messageService from "../../services/messageService";

const BookingsScreen = () => {
  const { width: screenWidth } = useWindowDimensions();
  const isTablet = screenWidth >= 768;
  const router = useRouter();
  const params = useLocalSearchParams();
  const [activeTab, setActiveTab] = useState("Upcoming");


  // Modal state for host profile
  const [showHostModal, setShowHostModal] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);

  // Modal state for booking cancellation
  const [showActionModal, setShowActionModal] = useState(false);
  const [actionType, setActionType] = useState(BOOKING_ACTION.CANCEL);
  const [actionBooking, setActionBooking] = useState(null);
  const [isActionLoading, setIsActionLoading] = useState(false);

  // Highlighting state for notifications
  const [highlightedBookingId, setHighlightedBookingId] = useState(
    params?.bookingId || null,
  );
  const [isHostMode, setIsHostMode] = useState(params?.hostMode === "true");

  // Toast Notification state
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState(TOAST_TYPE.SUCCESS);

  const showToast = (message, type = TOAST_TYPE.SUCCESS) => {
    setToastMessage(message);
    setToastType(type);
    setToastVisible(true);
  };

  /**
   * Get image from listing data - handles various formats
   * Returns full URL (with base URL if needed)
   */
  const getListingImage = async (listing, baseURL) => {
    if (!listing) return null;

    let imageUrl = null;

    // Try propertyImages first
    if (listing.propertyImages && listing.propertyImages.length > 0) {
      const firstImage = listing.propertyImages[0];
      if (typeof firstImage === "string") {
        imageUrl = firstImage;
      } else if (firstImage && firstImage.url) {
        imageUrl = firstImage.url;
      }
    }

    // Try images array
    if (!imageUrl && listing.images && listing.images.length > 0) {
      const firstImage = listing.images[0];
      if (typeof firstImage === "string") {
        imageUrl = firstImage;
      } else if (firstImage && firstImage.url) {
        imageUrl = firstImage.url;
      }
    }

    // Try coverImage
    if (!imageUrl && listing.coverImage) {
      if (typeof listing.coverImage === "string") {
        imageUrl = listing.coverImage;
      } else if (listing.coverImage.url) {
        imageUrl = listing.coverImage.url;
      }
    }

    // Return null if no image found
    if (!imageUrl) return null;

    // If URL is relative, prepend base URL
    if (imageUrl && typeof imageUrl === "string") {
      if (!imageUrl.startsWith("http") && !imageUrl.startsWith("blob:") && !imageUrl.startsWith("data:")) {
        return `${baseURL}${imageUrl.startsWith("/") ? "" : "/"}${imageUrl}`;
      }
    }

    return imageUrl;
  };

  /**
   * Fetch guest's own bookings from API
   * Uses /guest-bookings endpoint which returns ONLY this guest's bookings
   */
  /**
   * Raw fetcher for guest bookings — used by useCachedFetch.
   * Returns the formatted bookings array.
   */
  async function fetchBookingsRaw() {
    console.log("📋 [GuestBookings] Fetching guest-specific bookings...");

    const baseURL = await configService.getBaseURL();
    const result = await bookingService.fetchGuestBookings({}, { silent: true });

    if (result.success) {
      console.log(
        `✅ Fetched ${result.bookings?.length || 0} bookings from backend`,
      );

      const formattedBookings = await Promise.all(
        (result.bookings || []).map(async (booking) => {
          const id =
            typeof booking._id === "string"
              ? booking._id
              : (booking._id && booking._id.$oid) || "";
          const listing = booking.listing || {};
          const imageUrl = await getListingImage(listing, baseURL);
          const getFullAddress = () => {
            if (listing.address) {
              const parts = [
                listing.address.street,
                listing.address.city,
                listing.address.state,
                listing.address.country,
              ].filter(Boolean);
              if (parts.length > 0) return parts.join(", ");
            }
            return (
              listing.city ||
              listing.location ||
              listing.fullAddress ||
              "Location"
            );
          };
          return {
            id,
            createdAt: booking.createdAt,
            propertyName:
              listing.propertyTitle ||
              listing.propertyName ||
              listing.title ||
              listing.name ||
              "Property",
            location: getFullAddress(),
            fullAddress:
              listing.address?.fullAddress ||
              listing.fullAddress ||
              getFullAddress(),
            checkIn: formatDate(booking.checkIn),
            checkOut: formatDate(booking.checkOut),
            status: (() => {
              let mappedStatus = mapStatus(booking.status);
              if (mappedStatus === "reserved") {
                const bookingCreated = new Date(
                  booking.createdAt || booking.checkIn,
                ).getTime();
                const oneHourAgo = Date.now() - 60 * 60 * 1000;
                if (bookingCreated < oneHourAgo) {
                  mappedStatus = "expired";
                }
              }
              return mappedStatus;
            })(),
            bookingType: mapBookingType(
              booking.type || listing.pricingPeriod,
            ),
            image: imageUrl,
            rawCheckIn: booking.checkIn,
            rawCreatedAt: booking.createdAt,
            listingId: listing._id || listing.id,
            price: listing.price || 0,
            bedrooms: listing.bedrooms || 0,
            bathrooms: listing.bathrooms || 0,
            guests: listing.guests || 1,
            acceptRefund: listing.acceptRefund,
            amenities: listing.amenities || [],
            description: listing.description || "",
            hostId: listing.host?._id || listing.host,
            hostName: booking.host?.firstName
              ? `${booking.host.firstName} ${booking.host.lastName || ""}`.trim()
              : listing.host?.firstName
                ? `${listing.host.firstName} ${listing.host.lastName || ""}`.trim()
                : "Host",
            hostEmail: booking.host?.email || listing.host?.email || "",
            hostPhone: booking.host?.phone || listing.host?.phone || "",
            hostAvatar: booking.host?.avatar || listing.host?.avatar || null,
            nights: booking.nights,
            totalPrice: booking.totalPrice || booking.totalAmount?.price || 0,
            serviceCharge: booking.serviceCharge || booking.pricingBreakdown?.serviceCharge || 0,
            securityDeposit: booking.securityDeposit || booking.pricingBreakdown?.securityDeposit || 0,
            pricingBreakdown: booking.pricingBreakdown || null,
            extensions: booking.extensions || [],
            taxes: booking.taxes || 0,
            paymentMethod: booking.paymentMethod,
            refCode: booking.refCode || booking.referenceCode,
            additionalNotes: booking.additionalNotes,
          };
        }),
      );
      console.log(
        `✅ [GuestBookings] Loaded ${formattedBookings.length} bookings`,
      );
      return formattedBookings;
    } else {
      throw new Error(result.message || "Failed to load bookings");
    }
  }

  // ── Cached bookings (stale-while-revalidate) ──
  const {
    data: bookings,
    error: bookingsError,
    loading,
    refreshing,
    onRefresh: onCachedRefresh,
    mutate: mutateBookings,
  } = useCachedFetch(
    "bookings:guestBookings",
    fetchBookingsRaw,
    { revalidateOnFocus: true, staleTTL: 5_000 },
  );

  const safeBookings = useMemo(() => bookings || [], [bookings]);

  /**
   * Format date for display
   */
  const formatDate = (dateString) => {
    if (!dateString) return "TBD";
    const date = new Date(dateString);
    const options = { day: "numeric", month: "short", year: "numeric" };
    return date.toLocaleDateString("en-US", options).replace(",", ",");
  };

  /**
   * Map backend status to frontend format
   */
  const mapStatus = (status, checkOutDate) => {
    const statusMap = {
      PENDING: "pending",
      RESERVED: "reserved",
      CONFIRMED: "confirmed",
      ONGOING: "ongoing",
      COMPLETED: "completed",
      CHECKED_OUT: "completed",
      CHECKOUT: "completed",
      FINISHED: "completed",
      SUCCESSFUL: "completed",
      PAST: "completed",
      REVIEWED: "completed",
      CANCELED: "cancelled",
      CANCELLED: "cancelled",
      DECLINED: "cancelled",
      EXPIRED: "expired",
      PENDING_PAYMENT: "pending_payment",
    };
    let mapped = statusMap[status?.toUpperCase()] || "pending";
    if ((mapped === "confirmed" || mapped === "ongoing") && checkOutDate) {
      const coTime = new Date(checkOutDate).getTime();
      if (!isNaN(coTime) && coTime < Date.now()) {
        return "completed";
      }
    }
    return mapped;
  };

  /**
   * Map booking type to display format
   */
  const mapBookingType = (type) => {
    if (!type) return "Daily";
    const typeStr = String(type).toUpperCase();
    const typeMap = {
      DAILY: "Daily",
      WEEKLY: "Weekly",
      MONTHLY: "Monthly",
      YEARLY: "Yearly",
      NIGHT: "Daily",
      NIGHTLY: "Daily",
      WEEK: "Weekly",
      MONTH: "Monthly",
      YEAR: "Yearly",
    };
    return typeMap[typeStr] || "Daily";
  };

  useFocusEffect(
    useCallback(() => {
      // The backend does not publish booking socket events. Keep the focused
      // bookings view fresh so host/admin cancellations appear promptly.
      const refreshTimer = setInterval(() => mutateBookings(), 10000);
      const appStateSubscription = AppState.addEventListener("change", (state) => {
        if (state === "active") mutateBookings();
      });
      const handleVisible = () => {
        if (document.visibilityState === "visible") mutateBookings();
      };
      const hasWebDocumentEvents =
        Platform.OS === "web" &&
        typeof document !== "undefined" &&
        typeof document.addEventListener === "function";
      const hasWebWindowEvents =
        Platform.OS === "web" &&
        typeof window !== "undefined" &&
        typeof window.addEventListener === "function";
      if (hasWebDocumentEvents) {
        document.addEventListener("visibilitychange", handleVisible);
      }
      if (hasWebWindowEvents) {
        window.addEventListener("focus", mutateBookings);
      }
      return () => {
        clearInterval(refreshTimer);
        appStateSubscription.remove();
        if (hasWebDocumentEvents) {
          document.removeEventListener("visibilitychange", handleVisible);
        }
        if (hasWebWindowEvents) {
          window.removeEventListener("focus", mutateBookings);
        }
      };
    }, [mutateBookings]),
  );

  /**
   * Check for expired reservations and auto-cancel them
   * This handles cases where reservations expired while app was in background
   */
  const checkAndCancelExpiredReservations = useCallback(async () => {
    try {
      const now = Date.now();
      const expiredBookings = safeBookings.filter((booking) => {
        if (booking.status !== "reserved" && booking.status !== "pending_payment") return false;

        const bookingCreated = new Date(
          booking.rawCreatedAt || booking.rawCheckIn || booking.checkIn,
        ).getTime();
        const oneHourAgo = now - 60 * 60 * 1000;

        return bookingCreated < oneHourAgo;
      });

      if (expiredBookings.length > 0) {
        console.log(
          `[BookingsScreen] Found ${expiredBookings.length} expired reservations to cancel`,
        );

        // Cancel each expired booking
        for (const booking of expiredBookings) {
          try {
            console.log(
              `[BookingsScreen] Auto-cancelling expired booking ${booking.id}`,
            );
            await bookingService.updateBookingStatus(
              booking.id,
              "CANCELLED",
            );
          } catch (error) {
            console.error(
              `[BookingsScreen] Failed to cancel expired booking ${booking.id}:`,
              error,
            );
          }
        }

        // Refetch bookings to update UI
        if (onCachedRefresh) {
          onCachedRefresh();
        }
      }
    } catch (error) {
      console.error(
        "[BookingsScreen] Error checking expired reservations:",
        error,
      );
    }
  }, [safeBookings, onCachedRefresh]);

  useFocusEffect(
    useCallback(() => {
      checkAndCancelExpiredReservations();
    }, [checkAndCancelExpiredReservations]),
  );

  // Pull to refresh — delegates to the cached hook
  const onRefresh = () => {

    onCachedRefresh();
  };

  const handleTabPress = (tab) => {

    setActiveTab(tab);
  };

  /**
   * Filter bookings based on selected tab
   */
  const getBookingsForTab = () => {
    switch (activeTab) {
      case "Upcoming":
        return safeBookings.filter((b) =>
          ["pending", "reserved", "pending_payment", "confirmed", "ongoing"].includes(b.status) &&
          (!b.rawCheckOut || new Date(b.rawCheckOut).getTime() >= Date.now() || b.status === "ongoing"),
        );
      case "Completed":
        return safeBookings.filter((b) =>
          b.status === "completed" ||
          b.status === "checked_out" ||
          ((b.status === "confirmed" || b.status === "ongoing") && b.rawCheckOut && new Date(b.rawCheckOut).getTime() < Date.now())
        );
      case "Canceled":
        return safeBookings.filter(
          (b) => b.status === "cancelled" || b.status === "expired" || b.status === "declined",
        );
      default:
        return [];
    }
  };

  const handleViewDetails = (booking) => {
    try {
      const statusMap = {
        confirmed: "Confirmed",
        pending: "Pending",
        reserved: "Reserved",
        pending_payment: "Pending Payment",
        completed: "Completed",
        cancelled: "Cancelled",
        expired: "Expired",
      };

      const refCode =
        booking.refCode ||
        `LUN${booking.id?.slice(-8).toUpperCase() || Date.now().toString().slice(-6)}`;

      // Defensive: Only navigate if booking.id is a valid MongoDB ObjectId
      if (
        typeof booking.id === "string" &&
        booking.id.length === 24 &&
        /^[a-fA-F0-9]{24}$/.test(booking.id)
      ) {
        router.push({
          pathname: "/booking-details",
          params: {
            bookingId: booking.id, // Use formatted id for confirmation screen
            // ...existing params for backward compatibility
            id: booking.id,
            bookingRefCode: refCode,
            propertyName: booking.propertyName,
            propertyAddress: booking.fullAddress || booking.location || "",
            bookingType: booking.bookingType || "Daily",
            status: statusMap[booking.status] || booking.status,
            checkIn: booking.checkIn,
            checkOut: booking.checkOut,
            nights: booking.nights,
            guests: booking.guests,
            bookedOn: booking.createdAt,
            price: booking.totalPrice || 0,
            serviceCharge: booking.serviceCharge || 0,
            taxes: booking.taxes || 0,
            totalPaid: booking.totalPrice || 0,
            paymentMethod: booking.paymentMethod ? (booking.paymentMethod === "PAYSTACK" ? "Card (Paystack)" : booking.paymentMethod === "CARD" ? "Card" : booking.paymentMethod === "WALLET" ? "Wallet" : booking.paymentMethod) : "Card (Paystack)",
            guestName: booking.hostName || "Host",
            guestPhone: booking.hostPhone || "",
            guestEmail: booking.hostEmail || "",
            guestProfilePictureUrl: booking.hostAvatar || "",
            guestKycStatus: "VERIFIED",
            additionalNotes: booking.additionalNotes || "",
          },
        });
      } else {
        showToast("Invalid booking ID. Please contact support.", TOAST_TYPE.ERROR);
      }
    } catch (error) {
      console.error("Navigation error:", error);
    }
  };

  const handleCancelBooking = (booking) => {
    setActionBooking(booking);
    setActionType(BOOKING_ACTION.CANCEL);
    setShowActionModal(true);
  };

  /**
   * Execute booking action after modal confirmation
   */
  const handleActionConfirmed = async (reasonData) => {
    if (!actionBooking) return;

    setIsActionLoading(true);

    try {
      const result = await bookingService.updateBookingStatus(
        actionBooking.id,
        "CANCELLED",
        reasonData
      );

      setShowActionModal(false);
      setIsActionLoading(false);

      if (result.success) {
        showToast("Your booking has been cancelled successfully.");
        mutateBookings(safeBookings.map((booking) =>
          String(booking.id || booking._id) === String(actionBooking.id)
            ? { ...booking, status: "cancelled", cancelledAt: new Date().toISOString() }
            : booking,
        ));
        mutateBookings();
        setActionBooking(null);
      } else {
        showToast(result.message || "Failed to cancel booking", TOAST_TYPE.ERROR);
      }
    } catch (error) {
      console.error("Error cancelling booking:", error);
      setShowActionModal(false);
      setIsActionLoading(false);
      showToast("Failed to cancel booking. Please try again.", TOAST_TYPE.ERROR);
    }
  };

  /**
   * Close action modal
   */
  const handleActionModalClose = () => {
    if (!isActionLoading) {
      setShowActionModal(false);
      setActionBooking(null);
    }
  };

  const handlePayNow = async (booking) => {
    console.log("Pay now:", booking.id);
    
    // For PENDING_PAYMENT bookings, verify payment status first to avoid double payment
    if (booking.status === "pending_payment" && booking.paymentReference) {
      try {
        const token = await authService.getToken();
        if (!token) {
          showToast("Please log in to proceed with payment", TOAST_TYPE.ERROR);
          return;
        }

        const baseURL = await configService.getBaseURL();
        const response = await fetch(
          `${baseURL}/v1/payment/status/${booking.paymentReference}`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }
        );

        const data = await response.json();
        
        // If payment was already successful, redirect to booking details
        if (data.success && (data.status === 'COMPLETED' || data.gatewayStatus === 'success')) {
          Alert.alert(
            "Payment Already Completed",
            "Your payment for this booking was successful. Redirecting to booking details...",
            [
              {
                text: "View Booking",
                onPress: () => handleViewDetails(booking)
              }
            ]
          );
          return;
        }
      } catch (error) {
        console.error("[BookingsScreen] Error checking payment status:", error);
        // Continue to payment if check fails (fallback)
      }
    }

    // Navigate to booking summary with payment modal to select payment method
    router.push({
      pathname: "/booking-summary",
      params: {
        bookingId: booking.id,
        amount: booking.totalPrice || 0,
        price: booking.price || 0, // Listing price
        totalPrice: booking.totalPrice || 0,
        propertyName: booking.propertyName,
        listingId: booking.listingId,
        location: booking.location || "",
        coverImage: booking.image || "", 
        checkInDate: booking.rawCheckIn || booking.checkIn,
        checkOutDate: booking.rawCheckOut || booking.checkOut,
        bookingType: booking.bookingType,
        fromReservation: "true",
        showPaymentModal: "true",
        serviceCharge: booking.serviceCharge || 0,
        securityDeposit: booking.securityDeposit || 0,
        priceBreakdown: booking.pricingBreakdown ? JSON.stringify(booking.pricingBreakdown) : undefined
      },
    });
  };

  const handleChat = (booking) => {
    // Show host profile modal when clicking chat on confirmed booking
    setSelectedBooking(booking);
    setShowHostModal(true);
  };

  const handleMessageHost = async () => {
    const targetListingId = selectedBooking?.listingId;
    const bookingId = selectedBooking?.id;
    if (!targetListingId) {
      Alert.alert("Message Host", "Listing details not found for this booking.");
      setShowHostModal(false);
      return;
    }
    try {
      const conv = await messageService.startEnquiry({ listingId: targetListingId, bookingId });
      const cId = conv?._id || conv?.id;
      setShowHostModal(false);
      if (cId) {
        router.push(`/conversation?id=${cId}`);
      }
    } catch (err) {
      Alert.alert("Message Host", err.message || "Failed to start conversation with host.");
      setShowHostModal(false);
    }
  };

  const filteredBookings = getBookingsForTab();

  // Wrap getBookingsForTab to use safeBookings

  // Show loading state
  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <BookingsHeader activeTab={activeTab} onTabPress={handleTabPress} />
        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          <BookingSkeleton />
          <BookingSkeleton />
          <BookingSkeleton />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {/* Header with Tabs */}
      <View style={isTablet ? styles.containerTablet : undefined}>
        <BookingsHeader activeTab={activeTab} onTabPress={handleTabPress} />
      </View>

      {/* Bookings List */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, isTablet && { alignItems: "center" }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#4F46E5"]}
          />
        }
      >
        {bookingsError && (
          <View accessibilityRole="alert" style={{ paddingVertical: 12 }}>
            <Text style={{ color: "#9F1239", marginBottom: 8 }}>
              {bookings ? "Could not refresh bookings. Showing the last available data." : "Could not load bookings. Please try again."}
            </Text>
            <Pressable accessibilityRole="button" onPress={onCachedRefresh}>
              <Text style={{ color: "#192DFF", fontWeight: "600" }}>Try again</Text>
            </Pressable>
          </View>
        )}
        {filteredBookings.length > 0 ? (
          filteredBookings.map((booking, index) => (
            <View 
              key={booking.id}
              style={isTablet ? styles.containerTablet : undefined}
            >
              <BookingCard
                booking={booking}
                onViewDetails={handleViewDetails}
                onCancelBooking={handleCancelBooking}
                onPayNow={handlePayNow}
                onChat={handleChat}
              />
            </View>
          ))
        ) : !bookingsError ? (
          <View style={isTablet ? styles.containerTablet : undefined}>
            <EmptyBookingState 
              type={activeTab}
              onAction={() => router.push("/")}
            />
          </View>
        ) : null}
        {/* Bottom spacing for nav bar */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Host Profile Modal */}
      <HostProfileModal
        visible={showHostModal}
        onClose={() => setShowHostModal(false)}
        onMessageHost={handleMessageHost}
        hostId={selectedBooking?.hostId}
        isConfirmed={selectedBooking?.status === 'confirmed'}
        status={selectedBooking?.status}
        host={{
          name: selectedBooking?.hostName || "Host",
          email: selectedBooking?.hostEmail || "",
          phone: selectedBooking?.hostPhone || "",
          rating: selectedBooking?.hostRating || null,
          isVerified: true,
          avatar: selectedBooking?.hostAvatar || null,
        }}
      />

      {/* Booking Action Confirmation Modal */}
      <BookingActionModal
        visible={showActionModal}
        actionType={actionType}
        booking={actionBooking}
        isHost={false}
        onConfirm={handleActionConfirmed}
        onClose={handleActionModalClose}
        isLoading={isActionLoading}
      />

      {/* Toast Notification */}
      <ToastNotification
        visible={toastVisible}
        message={toastMessage}
        type={toastType}
        onHide={() => setToastVisible(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  containerTablet: {
    maxWidth: 650,
    width: "100%",
    alignSelf: "center",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  bottomSpacer: {
    height: 100,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    fontSize: 14,

    color: "#666666",
    marginTop: 12,
  },
});

export default BookingsScreen;
