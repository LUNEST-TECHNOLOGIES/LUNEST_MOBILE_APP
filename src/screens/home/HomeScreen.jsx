import { FlashList } from "@shopify/flash-list";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSegments } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  ActivityIndicator,
  Platform,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import EmptyState from "../../components/common/EmptyState";
import ListingSkeleton from "../../components/common/ListingSkeleton";
import Toast from "../../components/common/Toast";
import HomeHeader from "../../components/home/HomeHeader";
import NotificationAlert from "../../components/home/NotificationAlert";
import ProfileSetupBanner from "../../components/home/ProfileSetupBanner";
import SearchFilter from "../../components/home/SearchFilter";
import SectionHeader from "../../components/home/SectionHeader";
import TopPicksSection from "../../components/home/TopPicksSection";
import FilterModal from "../../components/modals/FilterModal";
import { CategorySlider } from "../../components/shared";
import PropertyListingCard from "../../components/shared/PropertyListingCard";
import { formatPlace } from "../../utils/listingLocation";
import { TourAnchor } from "../../components/tour";

import { usePremiumUI } from "../../hooks/usePremiumUI";
import authService from "../../services/authService";
import bookmarkService from "../../services/bookmarkService";
import configService from "../../services/configService";
import { isDeviceOffline } from "../../services/connectionService";
import listingService from "../../services/listingService";
import locationService from "../../services/locationService";
import notificationService from "../../services/notificationService";
import profileService from "../../services/profileService";
import storageService from "../../services/storageService";
import * as ImageUtils from "../../utils/imageUtils";
import { orderListingMedia, toMediaUrl } from "../../utils/listingMedia";
import { buildAPIFilters, formatParsedFilters, parseSearchQuery } from "../../utils/smartSearchParser";


/**
 * HomeScreen - Main dashboard with Fixed Header, Search, Category & Scrollable Content
 */

const HomeScreen = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all"); // Default to 'all' to show all listings
  const [showNotificationAlert, setShowNotificationAlert] = useState(false);
  const [showProfileSetupBanner, setShowProfileSetupBanner] = useState(false);
  // Encourage identity verification before people try to book (booking requires KYC).
  const [needsKyc, setNeedsKyc] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [activeFilters, setActiveFilters] = useState({});
  const [userId, setUserId] = useState(null);
  const [userLocation, setUserLocation] = useState("Getting location...");
  const [userCoordinates, setUserCoordinates] = useState(null);
  const [locationFetched, setLocationFetched] = useState(false);
  const [lastListingCount, setLastListingCount] = useState(0);
  const [topPicksListings, setTopPicksListings] = useState([]);
  const [notificationCount, setNotificationCount] = useState(0);
  const [bookmarkMap, setBookmarkMap] = useState({});
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState("success");
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isTablet = screenWidth >= 768;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const segments = useSegments();
  const isGuestHomeRoute =
    segments[0] === "(tabs)" &&
    (segments[1] === "index" || segments[1] === undefined);
  const queryClient = useQueryClient();
  const { triggerHaptic } = usePremiumUI();
  const lastNotificationFetchTimeRef = useRef(0);
  const refreshAvailabilityRef = useRef(null);
  const isForcedRefreshRef = useRef(false);
  const NOTIF_COOLDOWN = 60000; // 1 minute

  // ── Infinite Explore Listings (React Query) ──
  const {
    data: explorePages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading: loadingExplore,
    refetch: onRefresh,
  } = useInfiniteQuery({
    queryKey: ["exploreListings", activeCategory],
    queryFn: ({ pageParam = 1 }) => {
      const isRefresh = isForcedRefreshRef.current && pageParam === 1;
      if (pageParam === 1) isForcedRefreshRef.current = false; // Reset after use
      return fetchExploreListingsRaw(pageParam, isRefresh);
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      // Use backend pagination metadata to decide if there's more
      const pagination = lastPage.pagination;
      if (pagination && pagination.hasNext) {
        return pagination.currentPage + 1;
      }
      return undefined;
    },
    staleTime: 5 * 60_000, // 5 minutes
  });

  const [lastViewedTrigger, setLastViewedTrigger] = useState(0);

  // Flatten pages into a single array for FlashList & prioritize last viewed listing at top of state
  const safeExploreListings = useMemo(() => {
    const rawListings = explorePages?.pages.flatMap((page) => page.listings || []) || [];
    const lastId = listingService.getLastViewedListingId();
    const lastData = listingService.getLastViewedListingData();

    if (!lastId || rawListings.length === 0) return rawListings;

    const existingIndex = rawListings.findIndex(
      (item) => String(item.id || item._id) === String(lastId)
    );

    if (existingIndex > 0) {
      const copy = [...rawListings];
      const [viewedItem] = copy.splice(existingIndex, 1);
      return [viewedItem, ...copy];
    } else if (existingIndex === -1 && lastData) {
      return [lastData, ...rawListings];
    }

    return rawListings;
  }, [explorePages, lastViewedTrigger]);

  // Handle category filtering locally if needed, but we prefer server-side
  const filteredListings = safeExploreListings;

  const shouldShowSkeleton = loadingExplore && safeExploreListings.length === 0;

  // Check notification alert on mount (device-wide, not user-specific)
  useEffect(() => {
    checkFirstTimeUser();
    // Only fetch location once on initial mount
    if (!locationFetched) {
      fetchUserLocation();
    }
    fetchNotificationCount();
  }, []);

  // Load bookmark statuses when listings change
  useEffect(() => {
    if (safeExploreListings.length > 0 || topPicksListings.length > 0) {
      const allListings = [...(safeExploreListings), ...topPicksListings];
      if (allListings.length > 0) {
        loadBookmarkStatuses(allListings);
      }
    }
  }, [safeExploreListings, topPicksListings]);

  // Route focus is derived from Expo Router segments because this screen can
  // render before a child navigation object is available during startup.
  useEffect(() => {
    if (!isGuestHomeRoute) return;

    console.log("[HomeScreen] Screen focused — prioritizing last viewed property");
    setSearchQuery("");
    setLastViewedTrigger((prev) => prev + 1);
    fetchNotificationCount();
  }, [isGuestHomeRoute]);

  // Listing availability is changed by the backend only after a booking is
  // confirmed and restored after cancellation. Refresh while Home is visible
  // because this API currently has no client-facing socket stream.
  useEffect(() => {
    if (!isGuestHomeRoute) return;

    const refreshAvailability = () => refreshAvailabilityRef.current?.();
    const pollAvailability = () => {
      if (isDeviceOffline()) return;
      if (Platform.OS !== "web" && AppState.currentState !== "active") return;
      refreshAvailability();
    };
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") pollAvailability();
    });
    const handleVisible = () => {
      if (document.visibilityState === "visible") refreshAvailability();
    };
    const hasDocumentVisibilityEvents =
      typeof document !== "undefined" &&
      typeof document.addEventListener === "function";
    const hasWindowFocusEvents =
      typeof window !== "undefined" &&
      typeof window.addEventListener === "function";

    if (hasDocumentVisibilityEvents) {
      document.addEventListener("visibilitychange", handleVisible);
    }
    if (hasWindowFocusEvents) {
      window.addEventListener("focus", refreshAvailability);
    }
    return () => {
      subscription.remove();
      if (hasDocumentVisibilityEvents) {
        document.removeEventListener("visibilitychange", handleVisible);
      }
      if (hasWindowFocusEvents) {
        window.removeEventListener("focus", refreshAvailability);
      }
    };
  }, [isGuestHomeRoute]);

  // Fetch notification count
  const fetchNotificationCount = async (force = false) => {
    const now = Date.now();
    if (!force && now - lastNotificationFetchTimeRef.current < NOTIF_COOLDOWN) {
      return;
    }
    
    try {
      // Import notification service dynamically to avoid circular deps
      const notificationService = (
        await import("../../services/notificationService")
      ).default;
      const count = await notificationService.getUnreadCount("GUEST");
      setNotificationCount(count);
      lastNotificationFetchTimeRef.current = Date.now();
    } catch (error) {
      console.log("[HomeScreen] Error fetching notification count:", error);
    }
  };

  // Fetch user's current location - only fetches if not already cached or forced
  // Cross-platform compatible with iOS, Android, and Web
  const fetchUserLocation = async (forceRefresh = false) => {
    // Skip if already fetched and not forcing refresh
    if (locationFetched && !forceRefresh) {
      console.log("📍 [HomeScreen] Using cached location:", userLocation);
      return;
    }

    try {
      console.log("📍 [HomeScreen] Fetching user location (cross-platform)...");
      const locationData =
        await locationService.getCurrentLocationWithAddress();

      if (locationData && locationData.address) {
        const displayLocation = locationService.formatLocationDisplay(
          locationData.address,
        );

        // Check if location actually changed significantly
        const newCity =
          locationData.address.city || locationData.address.region;
        const newState = locationData.address.state;
        const locationChanged = displayLocation !== userLocation;

        setUserLocation(displayLocation || "Nigeria");
        setLocationFetched(true);
        console.log("📍 [HomeScreen] Location display:", displayLocation);

        // Store coordinates for top picks filtering (distance calculation)
        const coords = locationData.coords || (locationData.latitude ? locationData : null);
        if (coords && coords.latitude && coords.longitude) {
          setUserCoordinates({
            latitude: coords.latitude,
            longitude: coords.longitude,
          });
          console.log(
            "📍 [HomeScreen] Coordinates set:",
            `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`,
          );
        } else {
          console.warn("⚠️ [HomeScreen] No device coordinates available, using city fallback...");
          // Fallback: Geocode the locationQuery to get representative coordinates
          const locationQuery = newState || newCity;
          
          // Only attempt if we don't have coordinates already OR if location actually changed
          if (locationQuery && (!userCoordinates || locationChanged)) {
            try {
              const fallbackCoords = await locationService.getCoordinatesFromAddress(locationQuery);
              if (fallbackCoords) {
                setUserCoordinates(fallbackCoords);
                console.log("✅ [HomeScreen] City fallback coordinates obtained:", locationQuery);
              }
            } catch (e) {
              console.error("❌ [HomeScreen] City fallback geocoding failed:", e);
            }
          } else if (userCoordinates) {
             console.log("📍 [HomeScreen] Using existing coordinates for fallback");
          }
        }

        // Only refetch top picks if location actually changed or first time
        if (locationChanged || !locationFetched) {
          // Use state first for broader filtering, then fallback to city
          const locationQuery = newState || newCity;
          console.log(
            "🔍 [HomeScreen] Filtering top picks by location:",
            locationQuery,
          );
          fetchTopPicksListings(locationQuery);
        } else {
          console.log("[HomeScreen] Location unchanged, skipping top picks refresh");
        }
      } else {
        console.warn(
          "⚠️ [HomeScreen] No address data found, using fallback location",
        );
        setUserLocation("Nigeria");
        setLocationFetched(true);
        if (!locationFetched) {
          fetchTopPicksListings(null);
        }
      }
    } catch (error) {
      console.error(
        "❌ [HomeScreen] Error fetching location (may be permission denied or service unavailable):",
        error.message,
      );
      // Fallback to default location
      setUserLocation("Nigeria");
      setLocationFetched(true);
      console.log(
        "ℹ️ [HomeScreen] Using fallback location. Top picks will show all AVAILABLE/BOOKED listings.",
      );
      // Fetch top picks without location filter
      if (!locationFetched) {
        fetchTopPicksListings(null);
      }
    }
  };

  // Helper: Calculate distance between two coordinates using Haversine formula
  const calculateDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371; // Earth's radius in kilometers
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10; // Distance in km, rounded to 1 decimal
  };

  // Fetch top picks near user location
  // Includes distance calculation if coordinates available
  // Falls back to all AVAILABLE/BOOKED listings if location filter returns no results
  const fetchTopPicksListings = async (cityOrRegion) => {
    try {
      console.log(
        "🔍 [HomeScreen] Fetching top picks near:",
        cityOrRegion || "No location (all listings)",
      );
      const baseURL = await configService.getBaseURL();

      // Build filter for location-based listings with improved location matching
      let filters = {
        status: { $in: ["AVAILABLE", "BOOKED"] },
        // Availability changes immediately after payment confirmation/cancellation;
        // do not serve a stale search-cache copy for the Home Top Picks cards.
        refresh: true,
      };

      // Add location filter only if cityOrRegion is provided
      if (cityOrRegion) {
        filters.$or = [
          { city: { $regex: cityOrRegion, $options: "i" } },
          { state: { $regex: cityOrRegion, $options: "i" } },
          {
            "propertyLocation.city": { $regex: cityOrRegion, $options: "i" },
          },
          {
            "propertyLocation.state": { $regex: cityOrRegion, $options: "i" },
          },
          { "address.city": { $regex: cityOrRegion, $options: "i" } },
          { "address.state": { $regex: cityOrRegion, $options: "i" } },
        ];
        console.log(
          "📍 [HomeScreen] Location filter applied:",
          cityOrRegion,
        );
      } else {
        console.log(
          "📍 [HomeScreen] No location filter - showing all AVAILABLE/BOOKED listings",
        );
      }

      const result = await listingService.fetchListingsByStatus(filters);

      if (
        result &&
        result.success &&
        result.listings &&
        result.listings.length > 0
      ) {
        console.log(
          "✅ [HomeScreen] Found",
          result.listings.length,
          "listings matching filter",
        );

        // Calculate distances for proximity-based sorting if user coordinates available
        let listingsWithDistance = result.listings.map((listing) => {
          let distance = null;
          if (
            userCoordinates &&
            userCoordinates.latitude &&
            userCoordinates.longitude
          ) {
            const listingLat =
              listing.propertyLocation?.latitude || listing.latitude;
            const listingLon =
              listing.propertyLocation?.longitude || listing.longitude;
            if (listingLat != null && listingLon != null) {
              distance = calculateDistance(
                userCoordinates.latitude,
                userCoordinates.longitude,
                listingLat,
                listingLon,
              );
            }
          }
          return { ...listing, distance };
        });

        // Sort by distance if available, otherwise keep original order
        if (userCoordinates && userCoordinates.latitude) {
          listingsWithDistance = listingsWithDistance.sort(
            (a, b) =>
              (a.distance ?? Infinity) - (b.distance ?? Infinity),
          );
          console.log(
            "📏 [HomeScreen] Sorted by distance. Nearest:",
            listingsWithDistance[0]?.distance,
            "km",
          );
        } else {
          console.log(
            "⚠️ [HomeScreen] User coordinates unavailable - showing unordered listings",
          );
        }

        // Limit to 5 listings for top picks
        const topPicks = listingsWithDistance.slice(0, 5).map((listing) => {
          const cover = orderListingMedia(listing).cover;
          const imageUrl = toMediaUrl(cover, baseURL);

          return {
            id: listing._id || listing.id,
            _id: listing._id || listing.id,
            image: imageUrl, // Pass pre-resolved image URL or path
            title: listing.propertyName || listing.propertyTitle || "Property",
            location: formatPlace(listing, ["lga", "city"]) || listing.location || listing.propertyLocation?.name || "Nigeria",
            currencySymbol: (() => {
              const curr = listing.propertyPrice?.currency || listing.currency || "NGN";
              if (curr === "NGN" || curr === "naira") return "₦";
              if (curr === "USD" || curr === "usd") return "$";
              return "₦";
            })(),
            pricingPeriod: listing.pricingPeriod || listing.propertyPrice?.frequency || listing.propertyPrice?.pricingPeriod || listing.priceUnit || listing.rentalPeriod || listing.rentFrequency || listing.frequency || "night",
            price: listing.price || listing.propertyPrice?.price || 0,
            discountOffer: listing.discountOffer || null,
            rating: listing.averageRating || listing.rating || null,
            bedrooms: listing.bedrooms || 0,
            bathrooms: listing.bathrooms || 0,
            status: listing.status || "AVAILABLE",
            bookedUntil: listing.bookedUntil || null,
            amenities: listing.amenities || [],
            propertyLocation: listing.propertyLocation,
            propertyType: listing.propertyType,
            host: listing.host || {},
            listingData: listing,
          };
        });
        setTopPicksListings(topPicks);
        console.log(
          "🎯 [HomeScreen] Top picks ready:",
          topPicks.length,
          "properties",
        );
      } else if (cityOrRegion) {
        // If no location-specific listings found, try again without location filter
        console.warn(
          "⚠️ [HomeScreen] No listings found for location:",
          cityOrRegion,
          "- Trying with all listings...",
        );
        await fetchTopPicksListings(null);
      } else {
        setTopPicksListings([]);
        console.log(
          "ℹ️ [HomeScreen] No listings available (status: AVAILABLE or BOOKED)",
        );
      }
    } catch (error) {
      console.error("[HomeScreen] Error fetching top picks:", error);
      setTopPicksListings([]);
    }
  };

  refreshAvailabilityRef.current = () => {
    fetchTopPicksListings(locationFetched ? userLocation : null);
    isForcedRefreshRef.current = true;
    queryClient.invalidateQueries({ queryKey: ["exploreListings"] }).finally(() => {
      isForcedRefreshRef.current = false;
    });
  };

  // Initialize user data and profile setup
  useEffect(() => {
    initializeUserData();

    // Subscribe to profile changes to update banner when user updates profile
    const unsubscribe = profileService.addListener(async (profileData) => {
      if (userId && profileData) {
        await checkProfileSetup(profileData, userId);
      }
    });

    return () => unsubscribe();
  }, [userId]);

  const checkFirstTimeUser = async () => {
    try {
      // Use device-wide key for notification alert (not user-specific)
      // This ensures the alert shows even before user is logged in
      const hasSeenNotificationAlert = await storageService.getItem(
        "hasSeenNotificationAlert",
      );
      console.log("Has seen notification alert:", hasSeenNotificationAlert);
      if (!hasSeenNotificationAlert) {
        // Show notification alert after 1 second delay
        setTimeout(() => {
          console.log("Showing notification alert");
          setShowNotificationAlert(true);
        }, 1000);
      }
    } catch (error) {
      console.log("Error checking first time user:", error);
      // Show alert anyway if there's an error checking
      setTimeout(() => setShowNotificationAlert(true), 1000);
    }
  };

  const initializeUserData = async () => {
    try {
      // Get current user data for user-specific storage
      const authData = await authService.getUserData();
      const currentUserId = authData?.id || authData?.email;
      setUserId(currentUserId);

      if (currentUserId) {
        // Get profile data which contains phone and NIN
        const profileData = await profileService.getProfileData();
        await checkProfileSetup(profileData, currentUserId);
      }
    } catch (error) {
      console.log("Error initializing user data:", error);
    }
  };

  const checkProfileSetup = async (profileData, uid) => {
    try {
      // Profile setup is complete only when:
      // 1. Phone number is provided
      // 2. NIN is provided
      // Both are stored in profileData from profileService
      const isPhoneVerified =
        !!profileData?.phone && profileData.phone.trim().length > 0;
      const isNinVerified =
        !!profileData?.nin && profileData.nin.trim().length > 0;

      const isProfileComplete = isPhoneVerified && isNinVerified;
      const authData = (await authService.getUserData().catch(() => null)) || {};
      const isKycVerified =
        authData?.verified === true || ["VERIFIED", "APPROVED"].includes(authData?.kycStatus) ||
        profileData?.verified === true || ["VERIFIED", "APPROVED"].includes(profileData?.kycStatus);
      setNeedsKyc(!isKycVerified);

      if (!isProfileComplete || !isKycVerified) {
        setShowProfileSetupBanner(true);
      } else {
        setShowProfileSetupBanner(false);
        // Save the completed state for this specific user
        await storageService.setUserItem(uid, "hasCompletedProfileSetup", true);
      }
    } catch (error) {
      console.log("Error checking profile setup:", error);
      // Show banner by default if there's an error checking
      setShowProfileSetupBanner(true);
    }
  };

  const handleProfileSetupPress = () => {
    // Unverified: go straight to identity verification (needed to book); otherwise finish the profile.
    router.push(needsKyc ? "/kyc-verification" : "/personal-info-edit");
  };

  const handleProfileSetupComplete = async () => {
    try {
      if (userId) {
        await storageService.setUserItem(
          userId,
          "hasCompletedProfileSetup",
          true,
        );
      }
      setShowProfileSetupBanner(false);
      console.log("Profile setup completed");
    } catch (error) {
      console.log("Error saving profile setup state:", error);
    }
  };

  const handleEnableNotifications = async () => {
    try {
      // 1. Request native/web OS notification permission
      const status = await notificationService.requestPermission();
      console.log("[HomeScreen] Notification permission status:", status);

      // 2. Persist device-wide seen key
      await storageService.setItem("hasSeenNotificationAlert", true);
      setShowNotificationAlert(false);
      console.log("Notifications enabled");
    } catch (error) {
      console.log("Error saving notification preference:", error);
      setShowNotificationAlert(false);
    }
  };

  const handleSkipNotifications = async () => {
    try {
      // Use device-wide key for notification alert
      await storageService.setItem("hasSeenNotificationAlert", true);
      setShowNotificationAlert(false);
      console.log("Notifications skipped");
    } catch (error) {
      console.log("Error saving notification preference:", error);
    }
  };

  // Responsive bottom padding for nav bar
  // Debounce navigation to prevent double-taps
  const navigationTimeoutRef = useRef(null);
  
  const navigateToPropertyDetails = useCallback((listingId) => {
    if (navigationTimeoutRef.current) {
      console.log("[HomeScreen] Navigation debounced, ignoring tap");
      return;
    }
    
    navigationTimeoutRef.current = setTimeout(() => {
      navigationTimeoutRef.current = null;
    }, 300);
    
    console.log("[HomeScreen] Prefetching & Navigating to property details:", listingId);
    listingService.setLastViewedListing({ id: listingId });
    
    // Prefetch for ultra-snappy navigation
    queryClient.prefetchQuery({
      queryKey: ["listing", listingId],
      queryFn: async () => {
        const result = await listingService.fetchListingById(listingId);
        if (result && result.success) return result.listing || result.body;
        if (result && result._id) return result;
        throw new Error("Failed to prefetch");
      },
      staleTime: 10 * 60_000,
    });

    router.push({
      pathname: "/property-details",
      params: { listingId },
    });
  }, [router, queryClient]);

  const bottomNavHeight = screenHeight < 700 ? 70 : 85;
  const bottomPadding = bottomNavHeight + Math.max(insets.bottom, 10);

  // Pull to refresh — delegates explore listings to the cached hook
  // Spinner only for a pull the user made. Background refreshes (app comes back,
  // window focus) update the list quietly, so the screen doesn't flicker.
  const [refreshing, setRefreshing] = useState(false);
  const handleRefresh = useCallback(async () => {
    console.log("[HomeScreen] Pull-to-refresh triggered (Forced)");
    setRefreshing(true);
    isForcedRefreshRef.current = true;
    fetchUserLocation(true);
    fetchNotificationCount(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh]);

  /**
   * Raw fetcher for explore listings — used by useInfiniteQuery.
   * Returns the transformed array for a specific page.
   */
  async function fetchExploreListingsRaw(page = 1, refresh = false) {
    console.log(`[HomeScreen] Fetching explore listings (Page: ${page}, Category: ${activeCategory}, Refresh: ${refresh})`);
    const baseURL = await configService.getBaseURL();

    const convertImageUrl = (image) => {
      return ImageUtils.resolveImageUrlSync(image, baseURL);
    };

    // Prepare filters based on category
    const filters = {};
    if (activeCategory && activeCategory !== "all") {
      filters.propertyType = activeCategory;
    }
    const result = await listingService.fetchPaginatedListings({
      page,
      limit: 10,
      refresh,
      ...filters
    });

    const listings = result.listings || [];
    const pagination = result.pagination || {};

    if (listings && listings.length > 0) {
      const transformedListings = listings.map((listing) => {
        const ordered = orderListingMedia(listing);
        const processedImages = ordered.images
          .map(convertImageUrl)
          .filter(Boolean)
          .map((uri) => ({ uri, type: "image" }));

        const processedVideos = ordered.videos
          .map((v) => {
            const url = typeof v === "string" ? v : v?.url || v?.uri;
            return convertImageUrl(url);
          })
          .filter(Boolean)
          .map((uri) => ({ uri, type: "video" }));

        // Cover photo first, then the rest of the photos, then videos
        const combinedMedia = [...processedImages, ...processedVideos];

        const buildLocationString = () => {
          // Main card: LGA, City, State (e.g. "Kuje, Abuja, FCT")
          const place = formatPlace(listing, ["lga", "city", "state"]);
          if (place) return place;
          const city = listing.city || listing.propertyLocation?.city;
          const state = listing.state || listing.propertyLocation?.state;
          
          if (city && state) {
            return `${city}, ${state}`;
          } else if (city) {
            return city;
          } else if (state) {
            return state;
          } else {
            // Try to extract from address field
            const address = listing.address || listing.propertyLocation?.fullAddress;
            if (address && typeof address === 'string') {
              // Look for common patterns like "City, State" or "City State"
              const parts = address.split(',').map(p => p.trim()).filter(p => p);
              if (parts.length >= 2) {
                return `${parts[0]}, ${parts[1]}`;
              } else if (parts.length === 1) {
                // Try to split by space for patterns like "Lagos Nigeria"
                const spaceParts = parts[0].split(' ').filter(p => p.length > 2);
                if (spaceParts.length >= 2) {
                  return `${spaceParts[0]}, ${spaceParts[1]}`;
                }
              }
            }
            return address || "Nigeria";
          }
        };

        return {
          id: listing._id || listing.id,
          _id: listing._id || listing.id,
          images:
            combinedMedia.length > 0
              ? combinedMedia
              : [require("../../assets/images/prop_image.png")],
          title: listing.propertyTitle || listing.propertyName || "Untitled",
          location: buildLocationString(),
          price: listing.price || listing.propertyPrice?.price || 0,
          currency: (() => {
            const curr = listing.propertyPrice?.currency || listing.currency || "NGN";
            if (curr === "NGN" || curr === "naira") return "₦";
            if (curr === "USD" || curr === "usd") return "$";
            if (curr === "GBP" || curr === "gbp") return "£";
            if (curr === "EUR" || curr === "eur") return "€";
            return curr;
          })(),
          pricingPeriod: listing.pricingPeriod || listing.propertyPrice?.frequency || listing.propertyPrice?.pricingPeriod || listing.priceUnit || listing.rentalPeriod || listing.rentFrequency || listing.frequency || "night",
          discountOffer: listing.discountOffer || null,
          securityDeposit: listing.securityDeposit || listing.propertyPrice?.securityDeposit || 0,
          cleaningFee: listing.cleaningFee || listing.propertyPrice?.cleaningFee || 0,
          rating: listing.averageRating || listing.rating || null,
          isVerified: listing.host?.active === true,
          isAvailable: listing.status === "AVAILABLE",
          isFavorite: false,
          status: listing.status, // Pass the status for availability badge
          amenities: listing.amenities || [],
          host: listing.host || {},
          propertyType: listing.propertyType,
          bedrooms: listing.bedrooms,
          bathrooms: listing.bathrooms,
          guests: listing.guests,
          description: listing.description,
          latitude: listing.propertyLocation?.latitude || listing.latitude,
          longitude: listing.propertyLocation?.longitude || listing.longitude,
          propertyLocation: listing.propertyLocation,
          listingData: listing,
        };
      });

      console.log("[HomeScreen] Loaded", transformedListings.length, "explore listings");
      // Load bookmarks in background — don't block the return
      loadBookmarkStatuses(transformedListings);
      return { listings: transformedListings, pagination };
    }

    console.log("[HomeScreen] No listings available");
    return { listings: [], pagination: {} };
  }

  const handleNotificationPress = () => {
    console.log("Notifications pressed");
    router.push({
      pathname: "/notifications",
      params: { userType: "GUEST" },
    });
  };

  // Load bookmark statuses for all listings (Optimized Batch Version)
  const loadBookmarkStatuses = async (listings) => {
    try {
      if (!listings || listings.length === 0) return;

      console.log(
        "[HomeScreen] Loading bookmark statuses (Batch) for",
        listings.length,
        "listings",
      );
      
      const listingIds = listings.map(l => l.id || l._id).filter(Boolean);
      if (listingIds.length === 0) return;

      const result = await bookmarkService.checkBatchBookmarks(listingIds);
      
      if (result.success) {
        setBookmarkMap((prevMap) => ({
          ...prevMap,
          ...result.statuses
        }));
      }
    } catch (error) {
      console.error("[HomeScreen] Error loading batch bookmark statuses:", error);
    }
  };

  const handleLocationPress = async () => {
    console.log("Location pressed - refreshing location...");
    setUserLocation("Getting location...");
    await fetchUserLocation();
  };

  const handleFilterPress = () => {
    console.log("Filter pressed - opening filter modal");
    setShowFilterModal(true);
  };

  const handleSearchSubmit = () => {
    if (searchQuery.trim()) {
      console.log("[HomeScreen] Search submitted:", searchQuery);
      
      // Parse search query for smart filters
      const parsed = parseSearchQuery(searchQuery.trim());
      console.log("[HomeScreen] Parsed search:", parsed);
      
      // Build combined filters from parsed query + active filters
      const smartFilters = buildAPIFilters(parsed);
      const combinedFilters = {
        ...activeFilters,
        ...smartFilters,
        // Override with explicit filters if they exist
        bedrooms: smartFilters.bedrooms || activeFilters.bedrooms,
        bathrooms: smartFilters.bathrooms || activeFilters.bathrooms,
        location: smartFilters.location || activeFilters.location,
        minPrice: smartFilters.minPrice || activeFilters.minPrice,
        maxPrice: smartFilters.maxPrice || activeFilters.maxPrice,
        categories: smartFilters.categories?.length > 0 
          ? smartFilters.categories 
          : activeFilters.categories || [],
        amenities: smartFilters.amenities?.length > 0
          ? [...new Set([...(activeFilters.amenities || []), ...smartFilters.amenities])]
          : activeFilters.amenities || [],
        furnished: smartFilters.furnished || activeFilters.furnished || false,
        verifiedOnly: smartFilters.verifiedOnly || activeFilters.verifiedOnly || false,
      };
      
      console.log("[HomeScreen] Combined filters:", combinedFilters);
      
      router.push({
        pathname: "/search-results",
        params: {
          query: parsed.cleanQuery || searchQuery.trim(),
          filters: JSON.stringify(combinedFilters),
          smartFilters: JSON.stringify(smartFilters),
          parsedFilterSummary: formatParsedFilters(smartFilters),
        },
      });
    }
  };

  const handleApplyFilters = (filters) => {
    console.log("[HomeScreen] Applying filters:", filters);
    setActiveFilters(filters);
    setShowFilterModal(false);

    // Navigate to search results with filters
    router.push({
      pathname: "/search-results",
      params: {
        query: searchQuery.trim(),
        filters: JSON.stringify(filters),
      },
    });
  };

  const clearAllFilters = () => {
    setActiveFilters({});
  };

  const handleCategoryPress = (categoryKey) => {
    triggerHaptic('selection');
    setActiveCategory(categoryKey);
    console.log("Category selected:", categoryKey);
  };

  // Remove old EXPLORE_PROPERTIES constant
  // Now using exploreListings from state fetched from API

  const bookmarkMapRef = useRef(bookmarkMap);
  useEffect(() => {
    bookmarkMapRef.current = bookmarkMap;
  }, [bookmarkMap]);

  const handleItemPress = useCallback((id) => {
    console.log("[HomeScreen] Card pressed, navigating to property:", id);
    try {
      navigateToPropertyDetails(id);
    } catch (err) {
      console.error("[HomeScreen] Navigation error:", err);
    }
  }, [navigateToPropertyDetails]);

  const pendingBookmarks = useRef(new Set());
  const handleFavoritePress = useCallback(async (id) => {
    if (pendingBookmarks.current.has(id)) return;
    pendingBookmarks.current.add(id);
    const previous = bookmarkMapRef.current[id] || { isBookmarked: false, bookmarkId: null };
    const next = !previous.isBookmarked;
    const update = status => {
      bookmarkMapRef.current = { ...bookmarkMapRef.current, [id]: status };
      setBookmarkMap(map => ({ ...map, [id]: status }));
    };
    update({ ...previous, isBookmarked: next });
    try {
      const result = await bookmarkService.toggleBookmark(id, previous.isBookmarked, previous.bookmarkId);
      if (!result.success) throw new Error(result.message || "Failed to update bookmark");
      update({ isBookmarked: next, bookmarkId: next ? result.bookmarkId : null });
      queryClient.invalidateQueries({ queryKey: ["bookmarks"] });
      setToastMessage(next ? "Property saved to favorites" : "Property removed from favorites");
      setToastType(next ? "success" : "info");
    } catch (error) {
      update(previous);
      setToastMessage(error.message || "Failed to update bookmark");
      setToastType("error");
    } finally {
      pendingBookmarks.current.delete(id);
      setShowToast(true);
    }
  }, [queryClient]);

  const renderItem = useCallback(({ item, index }) => {
    const currentBookmarkStatus = bookmarkMap[item.id] || { isBookmarked: false, bookmarkId: null };
    return (
      <View style={isTablet ? { flex: 1, paddingHorizontal: 8, paddingBottom: 16 } : undefined}>
        <PropertyListingCard
          {...item}
          isFavorite={currentBookmarkStatus.isBookmarked}
          onPress={handleItemPress}
          onFavoritePress={handleFavoritePress}
        />
      </View>
    );
  }, [bookmarkMap, handleItemPress, handleFavoritePress, isTablet]);

  // Scrollable content below fixed header
  const renderScrollableContent = () => (
    <>
      {/* Profile Setup Banner */}
      <ProfileSetupBanner
        visible={showProfileSetupBanner}
        onPress={handleProfileSetupPress}
        {...(needsKyc
          ? { title: "Verify your identity to book", subtitle: "One quick check, then book any stay instantly.", icon: "shield-checkmark-outline" }
          : {})}
      />

      {/* Top Picks Near You Section - ONLY show when category is 'all' */}
      {(activeCategory === "all" || !activeCategory) && (
        <TourAnchor id="tour-property-card">
          <TopPicksSection
            externalListings={topPicksListings}
            bookmarkMap={bookmarkMap}
            onPropertyPress={(property) => {
              console.log("View property:", property.id);
              console.log("[HomeScreen] Property data structure:", {
                id: property.id,
                _id: property._id,
                latitude: property.latitude,
                longitude: property.longitude,
                propertyLocation: property.propertyLocation,
              });
              // Navigate to property details from Top Picks
              navigateToPropertyDetails(property.id);
            }}
            onFavoritePress={handleFavoritePress}
            onSeeAllPress={() => console.log("See all top picks")}
          />
        </TourAnchor>
      )}


      {/* Explore Now Section Header */}
      <SectionHeader title="Explore now" icon="compass" showSeeAll={false} />
      
      {/* Initial load skeletons */}
      {shouldShowSkeleton && (
        <View style={{ paddingHorizontal: 0 }}>
          <ListingSkeleton />
          <ListingSkeleton />
          <ListingSkeleton />
        </View>
      )}
    </>
  );

  // Empty state component for explore listings
  const renderExploreEmptyState = () => (
    <EmptyState 
      title="No Properties Found"
      message="We couldn't find any listings matching your current filters. Try adjusting them to see more options."
      buttonTitle="See all listings"
      onPress={() => {
        setActiveCategory("all");
        clearAllFilters();
      }}
    />
  );

  return (
    <View style={styles.container}>
      {/* Notification Permission Alert - Modal overlay */}
      <NotificationAlert
        visible={showNotificationAlert}
        onEnable={handleEnableNotifications}
        onSkip={handleSkipNotifications}
        onClose={handleSkipNotifications}
      />

      {/* Filter Modal */}
      <FilterModal
        visible={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        onApply={handleApplyFilters}
        initialFilters={activeFilters}
      />

      {/* FIXED HEADER - Does not scroll */}
      <View
        style={[
          styles.headerContainer,
        ]}
      >
        {/* Header with Location & Notification */}
        <HomeHeader
          location={userLocation}
          notificationCount={notificationCount}
          onNotificationPress={handleNotificationPress}
          onLocationPress={handleLocationPress}
        />

        {/* Search & Filter */}
        <SearchFilter
          value={searchQuery}
          onChangeText={setSearchQuery}
          onFilterPress={handleFilterPress}
          onSubmit={handleSearchSubmit}
          activeFilterCount={
            Object.keys(activeFilters).filter(
              (key) =>
                activeFilters[key] &&
                (Array.isArray(activeFilters[key])
                  ? activeFilters[key].length > 0
                  : true),
            ).length
          }
          activeFilters={activeFilters}
          onClearFilter={(filterKey) => {
            if (filterKey === 'all') {
              setActiveFilters({});
            } else {
              setActiveFilters(prev => {
                const newFilters = { ...prev };
                delete newFilters[filterKey];
                return newFilters;
              });
            }
          }}
        />

        {/* Category Slider */}
        <CategorySlider
          activeCategory={activeCategory}
          onCategoryPress={handleCategoryPress}
          availableListings={safeExploreListings}
        />
      </View>

      {/* SCROLLABLE CONTENT */}
      <View style={[styles.scrollableContainer, isTablet && styles.scrollableContainerTablet]}>
        <FlashList
        key={isTablet ? 'explore-grid-2' : 'explore-list-1'}
        data={filteredListings}
        keyExtractor={(item) => item.id}
        extraData={bookmarkMap} // Re-render when bookmarks change
        numColumns={isTablet ? 2 : 1}
        estimatedItemSize={isTablet ? 420 : 320}
        renderItem={renderItem}
        ListHeaderComponent={renderScrollableContent}
        ListEmptyComponent={
          !shouldShowSkeleton && filteredListings.length === 0 ? (
             filteredListings.length === 0 && safeExploreListings.length > 0 ? (
               // No listings for this category
               <EmptyState 
                 title="Category Empty"
                 message={`We don't have any ${activeCategory.replace(/-/g, " ")} properties right now. Check back soon!`}
                 buttonTitle="View All Categories"
                 onPress={() => setActiveCategory('all')}
               />
             ) : (
               <EmptyState 
                 title="No Listings Near You"
                 message={`We couldn't find anything in ${userLocation}. Try searching a nearby area or browse all available properties.`}
                 buttonTitle="Change Location"
                 onPress={handleLocationPress}
                 secondaryButtonTitle="See All Listings"
                 onSecondaryPress={() => {
                   console.log("[HomeScreen] User chose to see all listings");
                   setUserLocation("Nigeria");
                   fetchTopPicksListings(null);
                 }}
               />
             )
          ) : null
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: bottomPadding },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={["#010135"]}
            tintColor="#010135"
          />
        }
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={() => (
          isFetchingNextPage ? (
            <View style={{ paddingVertical: 20 }}>
              <ActivityIndicator size="small" color="#010135" />
            </View>
          ) : null
        )}
      />
      </View>

      {/* Toast notification */}
      <Toast
        visible={showToast}
        message={toastMessage}
        type={toastType}
        onHide={() => setShowToast(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  fixedHeader: {
    backgroundColor: "#FFFFFF",
    zIndex: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  scrollableContainer: {
    flex: 1,
  },
  scrollableContainerTablet: {
    maxWidth: 1100,
    width: "100%",
    alignSelf: "center",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  exploreEmptyState: {
    paddingVertical: 80,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  exploreEmptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  exploreEmptyTitle: {
    fontSize: 18,
    fontWeight: "700",

    color: "#292929",
    marginBottom: 8,
    textAlign: "center",
  },
  exploreEmptySubtext: {
    fontSize: 14,
    fontWeight: "500",

    color: "#6D6D6D",
    textAlign: "center",
    marginBottom: 6,
  },
  exploreEmptyHint: {
    fontSize: 12,
    fontWeight: "400",

    color: "#ABABAB",
    textAlign: "center",
  },
});

export default HomeScreen;
