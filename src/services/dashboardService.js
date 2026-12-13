/**
 * Dashboard Service
 * Handles fetching host dashboard stats and data
 * Ensures data isolation - each host only sees their own statistics
 */

import apiClient from "./apiClient";
import authService from "./authService";
import bookingService from "./bookingService";
import configService from "./configService";
import listingService from "./listingService";

class DashboardService {
  /**
   * Fetch host dashboard overview data
   * All data returned is specific to the authenticated host
   * @returns {Promise<Object>} Dashboard stats and data
   */
  async fetchHostDashboard() {
    console.log(
      "📊 [DashboardService] Fetching host-specific dashboard data...",
    );
    try {
      const token = await authService.getToken();
      if (!token) {
        return {
          success: false,
          message: "Not authenticated",
        };
      }

      const owner = await authService.getUserData();
      const ownerId = String(owner?.id || owner?._id || '');
      // Fetch all host-specific data in parallel for performance
      const [statsResult, listingsResult, bookingsResult, userProfileResult, notificationsResult] = await Promise.allSettled([
        apiClient.get("/v1/notifications/host/dashboard-stats", { silent: true }),
        listingService.fetchUserListings(), // Uses /my-listings - only host's listings
        bookingService.fetchHostBookings(), // Uses /my-bookings - only host's property bookings
        authService.fetchProfile(),
        apiClient.get("/v1/notifications?targetUserType=HOST&limit=15", { silent: true }),
      ]);

      const currentOwner = await authService.getUserData();
      if (ownerId !== String(currentOwner?.id || currentOwner?._id || '') ||
          statsResult.status !== 'fulfilled' || statsResult.value?.success === false ||
          listingsResult.status !== 'fulfilled' || !listingsResult.value?.success ||
          bookingsResult.status !== 'fulfilled' || !bookingsResult.value?.success) {
        return {success:false,message:'Connection interrupted. Your saved dashboard remains available.'};
      }
      // Handle results gracefully with strict unpacking and multi-layer fallbacks
      const rawStats = statsResult.status === 'fulfilled' ? statsResult.value : null;
      const stats = rawStats?.body || rawStats?.data?.body || rawStats?.data || rawStats || {};

      const rawListings = listingsResult.status === 'fulfilled' ? listingsResult.value : null;
      const listings = Array.isArray(rawListings)
        ? rawListings
        : (Array.isArray(rawListings?.listings) ? rawListings.listings : (Array.isArray(rawListings?.data) ? rawListings.data : []));

      const rawBookings = bookingsResult.status === 'fulfilled' ? bookingsResult.value : null;
      const bookings = Array.isArray(rawBookings)
        ? rawBookings
        : (Array.isArray(rawBookings?.bookings) ? rawBookings.bookings : (Array.isArray(rawBookings?.data) ? rawBookings.data : []));

      const userProfile = userProfileResult.status === 'fulfilled' ? (userProfileResult.value?.data || userProfileResult.value?.body || owner || {}) : owner || {};

      const rawNotifs = notificationsResult.status === 'fulfilled' ? notificationsResult.value : null;
      const notifications = Array.isArray(rawNotifs?.data?.notifications)
        ? rawNotifs.data.notifications
        : Array.isArray(rawNotifs?.notifications)
          ? rawNotifs.notifications
          : Array.isArray(rawNotifs?.data)
            ? rawNotifs.data
            : Array.isArray(rawNotifs?.body)
              ? rawNotifs.body
              : [];

      // Helper to safely parse financial numbers
      const parseAmount = (val) => {
        if (val === null || val === undefined) return 0;
        const num = Number(val);
        return isNaN(num) ? 0 : num;
      };

      // Filter bookings for UI displays and fallbacks
      const confirmedBookings = bookings.filter((b) => {
        const status = b.status ? b.status.toUpperCase() : "";
        return ["CONFIRMED", "ONGOING"].includes(status);
      });
      
      const completedBookings = bookings.filter((b) => {
        const status = b.status ? b.status.toUpperCase() : "";
        return status === "COMPLETED";
      });

      const validBookings = (Array.isArray(bookings) ? bookings : []).filter(
        (b) => !["EXPIRED", "FAILED", "CANCELLED", "PENDING_PAYMENT"].includes((b.status || "").toUpperCase()) && (b.paymentStatus || "").toUpperCase() !== "FAILED"
      );

      // Financial Multi-Layer Fallback Calculations
      const computedCompletedEarnings = completedBookings.reduce((sum, b) => {
        const pricing = b.pricingBreakdown || {};
        return sum + (Number(pricing.hostEarnings) || (Number(pricing.rentFee || 0) + Number(pricing.serviceCharge || 0) - Number(pricing.hostFee || 0) - Number(pricing.hostVat || 0)) || 0);
      }, 0);

      const computedOnHoldEarnings = confirmedBookings.reduce((sum, b) => {
        if (b.hostEarningsReleased) return sum;
        const pricing = b.pricingBreakdown || {};
        return sum + (Number(pricing.hostEarnings) || 0);
      }, 0);

      const computedOnHoldCaution = confirmedBookings.reduce((sum, b) => {
        const pricing = b.pricingBreakdown || {};
        return sum + (Number(pricing.securityDeposit || pricing.cautionFee || 0));
      }, 0);

      const totalBusinessEarnings = stats.totalEarnings !== undefined && stats.totalEarnings !== null
        ? parseAmount(stats.totalEarnings)
        : parseAmount(computedCompletedEarnings);

      const walletBalance = parseAmount(
        stats.walletBalance ?? 
        userProfile?.walletBalance ?? 
        userProfile?.wallet?.availableBalance ?? 
        userProfile?.balance ?? 
        0
      );

      const onHoldEarnings = parseAmount(stats.onHoldEarnings) || parseAmount(computedOnHoldEarnings);
      const onHoldCaution = parseAmount(stats.onHoldCaution) || parseAmount(computedOnHoldCaution);
      const pendingBalance = stats.pendingBalance !== undefined && stats.pendingBalance !== null && Number(stats.pendingBalance) > 0
        ? parseAmount(stats.pendingBalance)
        : parseAmount(onHoldEarnings + onHoldCaution);

      const totalBookings = typeof stats.totalBookings === "number" ? stats.totalBookings : validBookings.length;
      const totalListings = typeof stats.totalListings === "number" ? stats.totalListings : listings.length;

      const upcomingBookings = confirmedBookings.filter((b) => {
        const checkIn = new Date(b.checkIn);
        return checkIn > new Date();
      }).length;

      // Get base URL for image conversion
      const baseURL = await configService.getBaseURL();

      // Helper function to convert image URLs to full URLs
      const convertImageUrl = (image) => {
        if (!image) return null;
        // Handle object format: { url: '/uploads/listings/...', filename: '...' }
        if (typeof image === "object" && image.url) {
          if (image.url.startsWith("http")) return image.url;
          return `${baseURL}${image.url}`;
        }
        // Handle string format
        if (typeof image === "string") {
          if (image.startsWith("http")) return image;
          return `${baseURL}${image}`;
        }
        return null;
      };

      // Format listings for carousel
      const formattedListings = listings.slice(0, 5).map((listing) => {
        // Convert property images to full URLs
        const processedImages = (listing.images || listing.propertyImages || [])
          .map(convertImageUrl)
          .filter(Boolean);

        // Get location from various possible fields
        const locationCity =
          listing.city ||
          (listing.propertyLocation && listing.propertyLocation.city) ||
          (listing.address && listing.address.city) ||
          null;
        const locationState =
          listing.state ||
          (listing.propertyLocation && listing.propertyLocation.state) ||
          (listing.address && listing.address.state) ||
          null;
        const fullAddress =
          listing.propertyLocation && listing.propertyLocation.fullAddress
            ? listing.propertyLocation.fullAddress
            : null;

        // Build location string
        let displayLocation = "No location";
        if (fullAddress) {
          displayLocation = fullAddress;
        } else if (locationCity && locationState) {
          displayLocation = `${locationCity}, ${locationState}`;
        } else if (locationCity) {
          displayLocation = locationCity;
        } else if (listing.location) {
          displayLocation = listing.location;
        }

        const amenitiesSlice =
          listing.amenities && listing.amenities.length > 0
            ? listing.amenities.slice(0, 3)
            : [];

        // Get title from various possible fields
        const propertyTitle =
          listing.propertyTitle ||
          listing.propertyName ||
          listing.title ||
          "Untitled Property";

        return {
          id: listing._id,
          propertyName: propertyTitle,
          title: propertyTitle,
          location: displayLocation,
          price:
            listing.price ||
            (listing.propertyPrice && listing.propertyPrice.price) ||
            0,
          priceUnit: listing.pricingPeriod || listing.priceUnit || "Night",
          pricingPeriod: listing.pricingPeriod || "night",
          discountOffer: listing.discountOffer || null,
          rating: listing.rating || 0,
          isVerified: listing.verified || false,
          isAvailable:
            listing.status === "AVAILABLE" ||
            listing.status === "LIVE" ||
            listing.available !== false,
          amenities: listing.amenities || [], // Full amenities for detail view
          amenitiesPreview: amenitiesSlice, // Sliced version for card preview
          images: processedImages,
          image: processedImages[0] || null,
          status: listing.status,
          description: listing.description || "",
          bedrooms: listing.bedrooms || 0,
          bathrooms: listing.bathrooms || 0,
          guests: listing.guests || 0,
          propertyType: listing.propertyType || "Property",
          // Additional fields for detail view
          regulations: listing.regulations || [],
          houseRules: listing.houseRules || "",
          additionalRules: listing.additionalRules || "",
          features: listing.features || [],
          checkInTime: listing.checkInTime || "",
          checkOutTime: listing.checkOutTime || "",
          securityDeposit: listing.securityDeposit || 0,
          cleaningFee: listing.cleaningFee || 0,
          instantBooking: listing.instantBooking || false,
          address: listing.address || "",
          city: listing.city || locationCity || "",
          state: listing.state || locationState || "",
        };
      });

      // Calculate weekly data for charts (last 7 days)
      const weeklyBookingsData = this.calculateWeeklyData(validBookings, "checkIn");
      const weeklyEarningsData = this.calculateWeeklyEarnings(completedBookings);
      const weeklyDays = this.getWeeklyDays();

      // Get user info - use safe property access
      const userName =
        userProfile.fullName ||
        userProfile.firstName ||
        userProfile.name ||
        "Host";
      const userAddress = userProfile.address ? userProfile.address : null;
      const location =
        userAddress && userAddress.city ? userAddress.city : "Nigeria";
      const plan =
        userProfile && userProfile.hostPlan
          ? userProfile.hostPlan
          : "Basic Plan";

      console.log(
        `✅ [DashboardService] Dashboard loaded - ${totalListings} listings, ${totalBookings} bookings, ₦${totalBusinessEarnings} business earnings, ₦${walletBalance} wallet balance`,
      );

      // Calculate yearly data for combined chart
      const yearlyData = this.calculateYearlyData(validBookings, completedBookings);

      return {
        success: true,
        data: {
          userName,
          location: `${location}`,
          plan,
          totalEarnings: totalBusinessEarnings, // Business earnings from completed bookings
          walletBalance, // Actual wallet balance
          onHoldEarnings: stats.onHoldEarnings || 0,
          onHoldCaution: stats.onHoldCaution || 0,
          onHoldPlatformFee: stats.onHoldPlatformFee || 0,
          onHoldVat: stats.onHoldVat || 0,
          pendingBalance: stats.pendingBalance || ((stats.onHoldEarnings || 0) + (stats.onHoldCaution || 0)),
          pendingBalanceLabel: stats.pendingBalanceLabel || "Total On Hold:",
          hostRating: stats.hostRating || 0,
          hostRatingCount: stats.hostRatingCount || 0,
          totalBookings,
          totalListings,
          upcomingBookings,
          newMessages: 0, // Placeholder: Messaging feature is currently under development (Coming Soon)
          bookingsData: weeklyBookingsData,
          earningsData: weeklyEarningsData,
          weeklyDays,
          yearlyBookings: yearlyData.yearlyBookings,
          yearlyEarnings: yearlyData.yearlyEarnings,
          years: yearlyData.years,
          listings: formattedListings,
          listingStatuses: listings.map((listing) => ({
            id: String(listing._id || listing.id || ""),
            propertyName: listing.propertyName || listing.propertyTitle || listing.title || "your property",
            status: listing.status || "",
            approvalNoticePending: listing.approvalNoticePending === true,
          })).filter((listing) => listing.id),
          recentActivities: this.formatRecentActivities({
            bookings,
            listings,
            notifications,
          }),
        },
      };
    } catch (error) {
      console.error("❌ [DashboardService] Error fetching dashboard:", error);
      return {
        success: false,
        message: "Failed to load dashboard data",
      };
    }
  }

  /**
   * Helper to format relative time
   */
  formatTimeAgo(dateString) {
    if (!dateString) return "Just now";
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffInSec = Math.floor((now - date) / 1000);
      if (diffInSec < 60) return "Just now";
      if (diffInSec < 3600) return `${Math.floor(diffInSec / 60)}m ago`;
      if (diffInSec < 86400) return `${Math.floor(diffInSec / 3600)}h ago`;
      if (diffInSec < 604800) return `${Math.floor(diffInSec / 86400)}d ago`;
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch (e) {
      return "Recently";
    }
  }

  /**
   * Format recent activities combining in-app notifications, listing events, and bookings
   */
  formatRecentActivities({ bookings = [], listings = [], notifications = [] }) {
    const activities = [];
    const seenKeys = new Set();

    // 1. Convert In-App Notifications (Most accurate source of host events)
    for (const notif of notifications) {
      const notifId = notif._id || notif.id;
      const key = `notif_${notifId}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        const type = notif.type || "notification";
        const title = notif.title || "Notification";
        const subtitle = notif.message || notif.title || "View details";
        const listingId = notif.payload?.listingId || notif.relatedListing || null;
        const bookingId = notif.payload?.bookingId || notif.relatedBooking || null;
        const iconUri = notif.payload?.propertyImage || null;
        const createdAt = notif.createdAt || notif.timestamp || new Date().toISOString();

        activities.push({
          id: notifId || String(activities.length),
          title,
          subtitle,
          date: this.formatTimeAgo(createdAt),
          rawDate: new Date(createdAt).getTime() || 0,
          type,
          listingId,
          bookingId,
          iconUri,
        });
      }
    }

    // 2. Convert Listing Lifecycle Events (Pending review, Live approval)
    for (const listing of listings) {
      const listingId = listing._id || listing.id;
      const propertyName = listing.propertyTitle || listing.propertyName || listing.title || "your property";
      const imageUri = (listing.images && listing.images[0]) || (listing.propertyImages && listing.propertyImages[0]) || null;
      const listingStatus = (listing.status || "").toUpperCase();
      const listingTime = listing.updatedAt || listing.createdAt || listing.lastEditedAt;

      if (listingStatus === "PENDING") {
        const key = `listing_pending_${listingId}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          activities.push({
            id: key,
            title: "Listing Under Review 📋",
            subtitle: `"${propertyName}" submitted for admin review`,
            date: this.formatTimeAgo(listingTime),
            rawDate: new Date(listingTime).getTime() || 0,
            type: "listing_submitted",
            listingId,
            iconUri: imageUri,
          });
        }
      } else if (listingStatus === "AVAILABLE" || listingStatus === "LIVE") {
        const key = `listing_approved_${listingId}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          activities.push({
            id: key,
            title: "Listing Approved & Live 🎉",
            subtitle: `"${propertyName}" is published on LUNEST`,
            date: this.formatTimeAgo(listingTime),
            rawDate: new Date(listingTime).getTime() || 0,
            type: "listing_approved",
            listingId,
            iconUri: imageUri,
          });
        }
      }
    }

    // 3. Convert Recent Bookings
    for (const booking of bookings) {
      const bookingId = booking._id || booking.id;
      const key = `booking_${bookingId}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        const guest = booking.guest || {};
        const guestName = guest.firstName
          ? `${guest.firstName} ${guest.lastName || ""}`.trim()
          : (guest.fullName || "A guest");
        const listing = booking.listing || {};
        const propertyName = listing.propertyTitle || listing.propertyName || listing.title || "your property";
        const status = (booking.status || "").toUpperCase();
        const bookingTime = booking.updatedAt || booking.createdAt || booking.checkIn;

        let title = "";
        let subtitle = "";

        switch (status) {
          case "PENDING":
          case "RESERVED":
            title = `New Booking Request 📅`;
            subtitle = `${guestName} requested to book "${propertyName}"`;
            break;
          case "CONFIRMED":
            title = `Booking Confirmed ✅`;
            subtitle = `Confirmed stay for ${guestName} at "${propertyName}"`;
            break;
          case "COMPLETED":
            title = `Stay Completed 🌟`;
            subtitle = `${guestName} completed their stay at "${propertyName}"`;
            break;
          case "CANCELLED":
          case "CANCELED":
            title = `Booking Cancelled ❌`;
            subtitle = `Reservation cancelled for "${propertyName}"`;
            break;
          default:
            title = `Booking Activity`;
            subtitle = `Update for "${propertyName}"`;
        }

        activities.push({
          id: key,
          title,
          subtitle,
          date: this.formatTimeAgo(bookingTime),
          rawDate: new Date(bookingTime).getTime() || 0,
          type: "booking",
          bookingId,
          listingId: listing._id || booking.listingId,
        });
      }
    }

    // Sort newest to oldest
    activities.sort((a, b) => (b.rawDate || 0) - (a.rawDate || 0));

    return activities.slice(0, 6);
  }

  /**
   * Get rolling 7 day names ending today
   */
  getWeeklyDays() {
    const today = new Date();
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const weekDays = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      weekDays.push(dayNames[date.getDay()]);
    }
    return weekDays;
  }

  /**
   * Calculate weekly booking counts for chart
   * Returns array of numbers for the last 7 days ending today
   */
  calculateWeeklyData(bookings, dateField) {
    const today = new Date();
    const weekData = [];

    // Get data for last 7 days, starting from 6 days ago to today
    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);

      const count = (bookings || []).filter((b) => {
        const rawDate = b[dateField] || b.createdAt;
        if (!rawDate) return false;
        const bookingDate = new Date(rawDate);
        return !isNaN(bookingDate.getTime()) && bookingDate.toDateString() === date.toDateString();
      }).length;

      weekData.push(count);
    }

    return weekData;
  }

  /**
   * Calculate weekly earnings for chart
   */
  calculateWeeklyEarnings(completedBookings) {
    const today = new Date();
    const weekData = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);

      const dailyEarnings = (completedBookings || [])
        .filter((b) => {
          const rawDate = b.checkOut || b.completedAt || b.updatedAt || b.createdAt;
          if (!rawDate) return false;
          const bookingDate = new Date(rawDate);
          return !isNaN(bookingDate.getTime()) && bookingDate.toDateString() === date.toDateString();
        })
        .reduce((sum, b) => {
          const pricing = b.pricingBreakdown || {};
          const earnings = Number(pricing.hostEarnings) || (Number(pricing.rentFee || 0) + Number(pricing.serviceCharge || 0) - Number(pricing.hostFee || 0) - Number(pricing.hostVat || 0)) || Number(b.hostEarnings) || 0;
          return sum + earnings;
        }, 0);

      weekData.push(dailyEarnings);
    }

    return weekData;
  }

  /**
   * Calculate yearly data for combined chart
   * Returns arrays for last 4 years: bookings count and total earnings
   */
  calculateYearlyData(allBookings, completedBookings) {
    const currentYear = new Date().getFullYear();
    const years = [];
    const yearlyBookings = [];
    const yearlyEarnings = [];

    // Get data for last 4 years
    for (let i = 3; i >= 0; i--) {
      const year = currentYear - i;
      years.push(year.toString());

      // Count bookings for this year
      const bookingsThisYear = (allBookings || []).filter((b) => {
        const rawDate = b.createdAt || b.checkIn;
        if (!rawDate) return false;
        const bookingDate = new Date(rawDate);
        return !isNaN(bookingDate.getTime()) && bookingDate.getFullYear() === year;
      }).length;
      yearlyBookings.push(bookingsThisYear);

      // Sum earnings for this year
      const earningsThisYear = (completedBookings || [])
        .filter((b) => {
          const rawDate = b.checkOut || b.completedAt || b.updatedAt || b.createdAt;
          if (!rawDate) return false;
          const bookingDate = new Date(rawDate);
          return !isNaN(bookingDate.getTime()) && bookingDate.getFullYear() === year;
        })
        .reduce((sum, b) => {
          const pricing = b.pricingBreakdown || {};
          const earnings = Number(pricing.hostEarnings) || (Number(pricing.rentFee || 0) + Number(pricing.serviceCharge || 0) - Number(pricing.hostFee || 0) - Number(pricing.hostVat || 0)) || Number(b.hostEarnings) || 0;
          return sum + earnings;
        }, 0);
      yearlyEarnings.push(earningsThisYear);
    }

    return { years, yearlyBookings, yearlyEarnings };
  }
}

export default new DashboardService();
