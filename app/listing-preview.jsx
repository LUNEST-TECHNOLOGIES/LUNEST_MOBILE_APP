import { useLocalSearchParams, useRouter } from "expo-router";
import { formatOfferEndDate, getActiveDiscount } from "../src/utils/discountOffer";
import { periodWord } from "../src/utils/pricePeriod";
import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Image,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import { ChevronLeft } from "lucide-react-native";
import { formatAdditionalRules, formatHouseRules } from "../src/utils/houseRules";
import { formatAmenitiesList, formatAmenityLabel } from "../src/utils/amenityUtils";

// Status color configurations
const STATUS_CONFIG = {
  LIVE: { label: "LIVE", color: "#31EB3D", bgColor: "#E8F5E9" },
  AVAILABLE: { label: "LIVE", color: "#31EB3D", bgColor: "#E8F5E9" },
  ACTIVE: { label: "LIVE", color: "#31EB3D", bgColor: "#E8F5E9" },
  PENDING: { label: "PENDING", color: "#FF9800", bgColor: "#FFF3E0" },
  DRAFT: { label: "DRAFT", color: "#6371F1", bgColor: "#E8EAF6" },
  EXPIRED: { label: "EXPIRED", color: "#9E9E9E", bgColor: "#F5F5F5" },
  PAUSED: { label: "PAUSED", color: "#FD3131", bgColor: "#FFEBEE" },
  SUSPENDED: { label: "SUSPENDED", color: "#FD3131", bgColor: "#FFEBEE" },
  REJECTED: { label: "REJECTED", color: "#FD3131", bgColor: "#FFEBEE" },
  UNAVAILABLE: { label: "UNAVAILABLE", color: "#9E9E9E", bgColor: "#F5F5F5" },
};

// Status Badge Component
const StatusBadge = ({ status }) => {
  const normalizedStatus = status ? status.toUpperCase() : "PENDING";
  const config = STATUS_CONFIG[normalizedStatus] || STATUS_CONFIG.PENDING;

  return (
    <View
      style={[statusBadgeStyles.badge, { backgroundColor: config.bgColor }]}
    >
      <View
        style={[statusBadgeStyles.dot, { backgroundColor: config.color }]}
      />
      <Text style={[statusBadgeStyles.text, { color: config.color }]}>
        {config.label}
      </Text>
    </View>
  );
};

const statusBadgeStyles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginLeft: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  text: {
    fontSize: 12,
    fontWeight: "600",
  },
});

// Helper function to safely parse JSON arrays - defined outside component to prevent recreation
const safeParseArray = (value, defaultValue = []) => {
  if (!value) return defaultValue;
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : defaultValue;
  } catch (e) {
    console.warn("Error parsing array:", e);
    return defaultValue;
  }
};


import configService from "../src/services/configService";
import listingService from "../src/services/listingService";
import bookingService from "../src/services/bookingService";

const ListingPreview = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fetchedData, setFetchedData] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isHost = params.isHost === "true";
  // Real listing id for "Edit listing" (drafts and "unknown" placeholders can't be edited from here)
  const editableId = params.listingId && params.listingId !== "unknown" ? String(params.listingId) : null;

  // Fetch listing data from API if only listingId is provided
  useEffect(() => {
    const fetchListingData = async () => {
      // Only fetch if we have listingId but no title (indicating we need to fetch from API)
      if (params.listingId && !params.title && !params.propertyName) {
        setLoading(true);
        try {
          console.log(
            "📋 [ListingPreview] Fetching listing:",
            params.listingId,
          );
          const baseURL = await configService.getBaseURL();
          const result = await listingService.fetchListingById(
            params.listingId,
          );

          if (result.success && result.listing) {
            const listing = result.listing;

            const isVideoMedia = (item) => {
              if (!item) return false;
              if (typeof item === "object" && item.type === "video") return true;
              const url = typeof item === "string" ? item : item.url || item.uri || "";
              return /\.(mp4|mov|webm|avi|m4v|mkv)($|\?)/i.test(url) || url.includes("/videos/") || url.includes("propertyVideos");
            };

            const convertMediaItem = (media, forceType = null) => {
              if (!media) return null;
              let url = "";
              if (typeof media === "object") {
                url = media.url || media.uri || "";
              } else if (typeof media === "string") {
                url = media;
              }
              if (!url) return null;
              if (!url.startsWith("http") && !url.startsWith("blob:") && !url.startsWith("data:") && !url.startsWith("file:")) {
                url = `${baseURL}${url.startsWith("/") ? "" : "/"}${url}`;
              }
              return {
                type: forceType || (isVideoMedia(media) ? "video" : "photo"),
                url,
              };
            };

            const rawImages = listing.photos?.length
              ? listing.photos
              : listing.images?.length
                ? listing.images
                : listing.propertyImages || [];

            const rawVideos = listing.propertyVideos?.length
              ? listing.propertyVideos
              : listing.videos?.length
                ? listing.videos
                : listing.video
                  ? [listing.video]
                  : [];

            const processedVideos = (Array.isArray(rawVideos) ? rawVideos : [rawVideos])
              .map((v) => convertMediaItem(v, "video"))
              .filter(Boolean);

            const processedFromPhotos = (Array.isArray(rawImages) ? rawImages : [rawImages])
              .map((img) => convertMediaItem(img))
              .filter(Boolean);

            const photoItems = processedFromPhotos.filter((item) => item.type !== "video");
            const videoItems = [
              ...processedFromPhotos.filter((item) => item.type === "video"),
              ...processedVideos,
            ];
            const seenMedia = new Set();
            const combinedMedia = [...photoItems, ...videoItems].filter((item) => {
              if (!item?.url || seenMedia.has(item.url)) return false;
              seenMedia.add(item.url);
              return true;
            });

            // Build location string
            const locationCity =
              listing.city || listing.propertyLocation?.city || null;
            const locationState =
              listing.state || listing.propertyLocation?.state || null;
            let displayLocation = "No location";
            if (listing.propertyLocation?.fullAddress) {
              displayLocation = listing.propertyLocation.fullAddress;
            } else if (locationCity && locationState) {
              displayLocation = `${locationCity}, ${locationState}`;
            } else if (locationCity) {
              displayLocation = locationCity;
            }

            setFetchedData({
              title:
                listing.propertyName ||
                listing.propertyTitle ||
                listing.title ||
                "Untitled Property",
              propertyType: listing.propertyType || "Property",
              location: displayLocation,
              price: listing.price || listing.propertyPrice?.price || 0,
              priceLabel: "₦",
              period: listing.pricingPeriod || String(listing.propertyPrice?.frequency || "").replace(/^per\s+/i, "") || "Night",
              discountOffer: listing.discountOffer || null,
              available: listing.available !== false,
              description: listing.description || "",
              bedrooms: listing.bedrooms || 0,
              guests: listing.guests || 1,
              bathrooms: listing.bathrooms || 0,
              amenities: formatAmenitiesList(
                listing.amenities || listing.selectedAmenities || [],
                listing.customAmenities || []
              ),
              regulations: formatHouseRules(listing.regulations, listing.houseRules),
              landmarks: listing.landmarks || [],
              features: listing.features || [],
              images: combinedMedia.map((m) => m.url),
              media: combinedMedia,
              status: listing.status ? listing.status.toUpperCase() : "PENDING",
              additionalRules: formatAdditionalRules(listing.additionalRules),
              checkInTime: listing.checkInTime || "",
              checkOutTime: listing.checkOutTime || "",
              securityDeposit: listing.securityDeposit || 0,
              cleaningFee: listing.cleaningFee || 0,
              instantBooking: listing.instantBooking || false,
              address: listing.address || "",
              city: locationCity || "",
              state: locationState || "",
            });
            console.log(
              "✅ [ListingPreview] Fetched listing data successfully",
            );
          } else {
            console.warn(
              "⚠️ [ListingPreview] Failed to fetch listing:",
              result.message,
            );
          }
        } catch (error) {
          console.error("❌ [ListingPreview] Error fetching listing:", error);
        } finally {
          setLoading(false);
        }
      }
    };

    fetchListingData();
  }, [params.listingId]);

  useEffect(() => {
    const fetchReviews = async () => {
      const targetId = params.listingId || fetchedData?._id || fetchedData?.id;
      if (!targetId) return;
      try {
        setReviewsLoading(true);
        const res = await bookingService.fetchListingReviews(targetId);
        if (res?.success && Array.isArray(res.reviews)) {
          setReviews(res.reviews);
        }
      } catch (err) {
        console.warn("Error fetching reviews for preview:", err);
      } finally {
        setReviewsLoading(false);
      }
    };
    fetchReviews();
  }, [params.listingId, fetchedData?._id]);

  const listingData = useMemo(() => {
    // Use fetched data if available
    if (fetchedData) {
      return fetchedData;
    }

    try {
      const isVideoMedia = (item) => {
        if (!item) return false;
        if (typeof item === "object" && item.type === "video") return true;
        const url = typeof item === "string" ? item : item.url || item.uri || "";
        return /\.(mp4|mov|webm|avi|m4v|mkv)($|\?)/i.test(url) || url.includes("/videos/") || url.includes("propertyVideos");
      };

      const rawPhotosFallback = safeParseArray(params.images, []).length
        ? safeParseArray(params.images, [])
        : safeParseArray(params.photos, []).length
          ? safeParseArray(params.photos, [])
          : safeParseArray(params.propertyImages, []);
      const rawVideosFallback = safeParseArray(params.propertyVideos, []).length
        ? safeParseArray(params.propertyVideos, [])
        : safeParseArray(params.videos, []).length
          ? safeParseArray(params.videos, [])
          : params.video
            ? [params.video]
            : [];

      const photoFallback = rawPhotosFallback
        .map((p) => ({ type: isVideoMedia(p) ? "video" : "photo", url: typeof p === "string" ? p : p?.url || p?.uri || "" }))
        .filter((m) => m.url);
      const videoFallback = [
        ...rawVideosFallback.map((v) => ({ type: "video", url: typeof v === "string" ? v : v?.url || v?.uri || "" })),
        ...photoFallback.filter((m) => m.type === "video"),
      ].filter((m) => m.url);
      const mediaFallback = [
        ...photoFallback.filter((m) => m.type !== "video"),
        ...videoFallback,
      ];

      return {
        title: params.title || params.propertyName || "Untitled Property",
        propertyType: params.propertyType || "Property",
        location: params.location || "No location provided",
        price: params.price ? parseInt(params.price) : 0,
        priceLabel: params.priceLabel || "₦",
        period: params.period || "Night",
        discountOffer: (() => {
          try { return params.discountOffer ? JSON.parse(params.discountOffer) : null; } catch { return null; }
        })(),
        available: params.available !== "false",
        description: params.description || "",
        bedrooms: params.bedrooms ? parseInt(params.bedrooms) : 0,
        guests: params.guests ? parseInt(params.guests) : 0,
        bathrooms: params.bathrooms ? parseInt(params.bathrooms) : 0,
        amenities: formatAmenitiesList(
          safeParseArray(params.amenities, []),
          safeParseArray(params.customAmenities, [])
        ),
        regulations: formatHouseRules(safeParseArray(params.regulations, []), params.houseRules),
        landmarks: safeParseArray(params.landmarks, []),
        features: safeParseArray(params.features, []),
        media: mediaFallback,
        images: mediaFallback.map((m) => m.url),
        status: params.status || "PENDING",
        // Additional fields
        additionalRules: formatAdditionalRules(params.additionalRules),
        checkInTime: params.checkInTime || "",
        checkOutTime: params.checkOutTime || "",
        securityDeposit: params.securityDeposit
          ? parseInt(params.securityDeposit)
          : 0,
        cleaningFee: params.cleaningFee ? parseInt(params.cleaningFee) : 0,
        instantBooking: params.instantBooking === "true",
        address: params.address || "",
        city: params.city || "",
        state: params.state || "",
      };
    } catch (error) {
      console.error("Error parsing listing data:", error);
      return {
        title: "Untitled Property",
        propertyType: "Property",
        location: "No location provided",
        price: 0,
        priceLabel: "₦",
        period: "Night",
        available: true,
        description: "",
        bedrooms: 0,
        guests: 0,
        bathrooms: 0,
        amenities: [],
        regulations: [],
        additionalRules: [],
        landmarks: [],
        features: [],
        media: [],
        images: [],
        status: "PENDING",
      };
    }
  }, [params, fetchedData]);

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={8}
        >
          <ChevronLeft size={24} color="#010135" />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {listingData.title}
        </Text>
        <View style={styles.headerRight}>
          <StatusBadge status={listingData.status} />
        </View>
      </View>

      {/* Main Content */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Media Carousel (Videos & Photos) */}
        <View style={[styles.imageSection, { height: screenWidth * 0.75 }]}>
          {(!listingData.media || listingData.media.length === 0) &&
          (!listingData.images || listingData.images.length === 0) ? (
            <Image
              style={[styles.image, { width: screenWidth }]}
              source={require("../src/assets/images/prop_image.png")}
              resizeMode="cover"
            />
          ) : (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onScroll={(event) => {
                const index = Math.round(
                  event.nativeEvent.contentOffset.x / screenWidth,
                );
                const count = (listingData.media || listingData.images || []).length;
                setCurrentImageIndex(Math.min(index, Math.max(0, count - 1)));
              }}
              scrollEventThrottle={16}
            >
              {(listingData.media && listingData.media.length > 0
                ? listingData.media
                : (listingData.images || []).map((img) => ({
                    type: "photo",
                    url: typeof img === "string" ? img : img?.url || img?.uri || "",
                  }))
              )
                .filter((m) => m && m.url)
                .map((mediaItem, index) => {
                  if (mediaItem.type === "video") {
                    return (
                      <View
                        key={`vid-${index}`}
                        style={[
                          styles.image,
                          {
                            width: screenWidth,
                            backgroundColor: "#000000",
                            justifyContent: "center",
                            alignItems: "center",
                          },
                        ]}
                      >
                        <PreviewVideoPlayer
                          uri={mediaItem.url}
                          style={[
                            styles.image,
                            { width: screenWidth },
                            Platform.OS === "web" && {
                              objectFit: "contain",
                              width: "100%",
                              height: "100%",
                            },
                          ]}
                        />
                      </View>
                    );
                  }

                  return (
                    <Image
                      key={`img-${index}`}
                      style={[styles.image, { width: screenWidth }]}
                      source={{ uri: mediaItem.url }}
                      resizeMode="cover"
                      defaultSource={require("../src/assets/images/prop_image.png")}
                      onError={(e) => {
                        console.warn(
                          "Image failed to load:",
                          mediaItem.url,
                          e.nativeEvent?.error,
                        );
                      }}
                    />
                  );
                })}
            </ScrollView>
          )}

          {/* Media Counter */}
          {listingData?.status?.toUpperCase() !== "DRAFT" &&
            (listingData.media || listingData.images) &&
            (listingData.media || listingData.images).length > 0 && (
              <View style={styles.imageCounter}>
                <Text style={styles.imageCounterText}>
                  {currentImageIndex + 1}/
                  {(listingData.media || listingData.images).length}
                </Text>
              </View>
            )}
        </View>

        {/* Property Info Section */}
        <View style={styles.infoSection}>
          {/* Title and Location */}
          <View style={styles.titleBlock}>
            <Text style={styles.propertyTitle} numberOfLines={2}>
              {listingData.title}
            </Text>
            <Text style={styles.location}>{listingData.location}</Text>
          </View>

          {/* Price and Availability */}
          <View style={styles.priceBlock}>
            <View style={styles.priceInfo}>
              {(() => {
                const offer = listingData.discountOffer;
                const active = getActiveDiscount(offer);
                const pct = active?.percentage || 0;
                const shown = active ? Math.round(listingData.price * (1 - pct / 100)) : listingData.price;
                const startsLater = !active && offer?.enabled && offer?.startDate && new Date(offer.startDate) > new Date();
                return (
                  <>
                    {active ? (
                      <View style={styles.promoRow}>
                        <View style={styles.promoBadge}>
                          <Text style={styles.promoBadgeText}>{pct}% OFF</Text>
                        </View>
                        <Text style={styles.promoOriginal}>
                          {listingData.priceLabel}{listingData.price.toLocaleString()}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={styles.price}>
                      {listingData.priceLabel}
                      {shown.toLocaleString()}
                    </Text>
                    <Text style={styles.priceUnit}>per {periodWord(listingData.period).toLowerCase()}</Text>
                    {active ? (
                      <Text style={styles.promoEnds}>Promo ends {formatOfferEndDate(offer)}</Text>
                    ) : startsLater ? (
                      <Text style={styles.promoEnds}>
                        {offer.percentage}% promo starts {new Date(offer.startDate).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
                      </Text>
                    ) : null}
                  </>
                );
              })()}
            </View>
            {/* Show availability only for approved/live listings, otherwise show status */}
            {(() => {
              const status = listingData.status
                ? listingData.status.toUpperCase()
                : "PENDING";
              const isApproved =
                status === "LIVE" ||
                status === "ACTIVE" ||
                status === "AVAILABLE";

              if (isApproved) {
                return (
                  <View
                    style={[
                      styles.availabilityBadge,
                      listingData.available
                        ? styles.availableBadge
                        : styles.unavailableBadge,
                    ]}
                  >
                    <Text
                      style={[
                        styles.availabilityText,
                        listingData.available
                          ? styles.availableText
                          : styles.unavailableText,
                      ]}
                    >
                      {listingData.available ? "Available" : "Unavailable"}
                    </Text>
                  </View>
                );
              } else {
                // Show status badge for non-approved listings
                const statusConfig =
                  STATUS_CONFIG[status] || STATUS_CONFIG.PENDING;
                return (
                  <View
                    style={[
                      styles.availabilityBadge,
                      { backgroundColor: statusConfig.bgColor },
                    ]}
                  >
                    <Text
                      style={[
                        styles.availabilityText,
                        { color: statusConfig.color },
                      ]}
                    >
                      {statusConfig.label}
                    </Text>
                  </View>
                );
              }
            })()}
          </View>

          {/* Property Details Grid */}
          <View style={styles.detailsGrid}>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Bedrooms</Text>
              <Text style={styles.detailValue}>{listingData.bedrooms}</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Bathrooms</Text>
              <Text style={styles.detailValue}>{listingData.bathrooms}</Text>
            </View>
            <View style={styles.detailItem}>
              <Text style={styles.detailLabel}>Guests</Text>
              <Text style={styles.detailValue}>{listingData.guests}</Text>
            </View>
          </View>
        </View>

        {/* Description Section */}
        {listingData.description ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Description</Text>
            <Text style={styles.sectionContent}>{listingData.description}</Text>
          </View>
        ) : null}

        {/* Check-in/Check-out Times Section */}
        {(listingData.checkInTime || listingData.checkOutTime) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Check-in / Check-out</Text>
            <View style={styles.timesContainer}>
              {listingData.checkInTime && (
                <View style={styles.timeItem}>
                  <Text style={styles.timeLabel}>Check-in</Text>
                  <Text style={styles.timeValue}>
                    {listingData.checkInTime}
                  </Text>
                </View>
              )}
              {listingData.checkOutTime && (
                <View style={styles.timeItem}>
                  <Text style={styles.timeLabel}>Check-out</Text>
                  <Text style={styles.timeValue}>
                    {listingData.checkOutTime}
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Additional Fees Section */}
        {(listingData.securityDeposit > 0 || listingData.cleaningFee > 0) && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Additional Fees</Text>
            <View style={styles.feesContainer}>
              {listingData.securityDeposit > 0 && (
                <View style={styles.feeItem}>
                  <Text style={styles.feeLabel}>Security Deposit</Text>
                  <Text style={styles.feeValue}>
                    ₦{listingData.securityDeposit.toLocaleString()}
                  </Text>
                </View>
              )}
              {listingData.cleaningFee > 0 && (
                <View style={styles.feeItem}>
                  <Text style={styles.feeLabel}>Cleaning Fee</Text>
                  <Text style={styles.feeValue}>
                    ₦{listingData.cleaningFee.toLocaleString()}
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Amenities Section */}
        {listingData.amenities && listingData.amenities.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>What You Get</Text>
            <View style={styles.amenitiesContainer}>
              {listingData.amenities.map((amenity, index) => {
                const label = formatAmenityLabel(amenity);
                if (!label) return null;
                return (
                  <View key={index} style={styles.amenityItem}>
                    <View style={styles.amenityCheckmark}>
                      <Text style={styles.checkmark}>✓</Text>
                    </View>
                    <Text style={styles.amenityText}>{label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Features Section */}
        {listingData.features && listingData.features.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Features</Text>
            <View style={styles.listContainer}>
              {listingData.features.map((feature, index) => (
                <View key={index} style={styles.listItem}>
                  <View style={styles.listDot} />
                  <Text style={styles.listText}>{feature}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Regulations Section */}
        {listingData.regulations && listingData.regulations.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>House Rules</Text>
            <View style={styles.listContainer}>
              {listingData.regulations
                .filter(Boolean) // Ensure no null/undefined values
                .map((regulation, index) => (
                  <View key={index} style={styles.listItem}>
                    <View style={styles.listDot} />
                    <Text style={styles.listText}>
                      {String(regulation || "")}
                    </Text>
                  </View>
                ))}
            </View>
          </View>
        )}

        {listingData.additionalRules?.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Additional Rules</Text>
            <View style={styles.listContainer}>
              {listingData.additionalRules.map((rule, index) => (
                <View key={index} style={styles.listItem}>
                  <View style={styles.listDot} />
                  <Text style={styles.listText}>{rule}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Landmarks Section */}
        {listingData.landmarks && listingData.landmarks.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Nearby Landmarks</Text>
            <View style={styles.listContainer}>
              {listingData.landmarks.map((landmark, index) => (
                <View key={index} style={styles.listItem}>
                  <View style={styles.listDot} />
                  <Text style={styles.listText}>{String(landmark || "")}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Guest Reviews Section */}
        <View style={styles.section}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <Text style={styles.sectionTitle}>Guest Reviews & Ratings</Text>
            <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#FEF3C7", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 14 }}>
              <Text style={{ fontSize: 13, color: "#D97706", fontWeight: "700", marginRight: 4 }}>★</Text>
              <Text style={{ fontSize: 12, color: "#B45309", fontWeight: "700" }}>
                {reviews.length > 0
                  ? (reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / reviews.length).toFixed(1)
                  : "New"} ({reviews.length})
              </Text>
            </View>
          </View>

          {reviewsLoading ? (
            <ActivityIndicator size="small" color="#008751" style={{ marginVertical: 14 }} />
          ) : reviews && reviews.length > 0 ? (
            <View style={{ gap: 12 }}>
              {reviews.map((rev, idx) => (
                <View key={rev.id || idx} style={{ backgroundColor: "#F8FAFC", padding: 14, borderRadius: 12, borderWidth: 1, borderColor: "#E2E8F0" }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <Text style={{ fontSize: 14, fontWeight: "600", color: "#1E293B" }}>
                      {rev.reviewer?.fullName || rev.guestName || "Verified Guest"}
                    </Text>
                    <Text style={{ fontSize: 12, color: "#D97706", fontWeight: "700" }}>
                      {"★".repeat(Math.min(5, Math.max(1, Math.round(rev.rating || 5))))}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, color: "#475569", lineHeight: 18 }}>
                    {rev.comment || rev.reviewText || "Great stay! Highly recommended."}
                  </Text>
                  {rev.createdAt && (
                    <Text style={{ fontSize: 10, color: "#94A3B8", marginTop: 6 }}>
                      {new Date(rev.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </Text>
                  )}
                </View>
              ))}
            </View>
          ) : (
            <View style={{ backgroundColor: "#F8FAFC", padding: 16, borderRadius: 12, alignItems: "center" }}>
              <Text style={{ fontSize: 13, color: "#64748B", textAlign: "center", lineHeight: 18 }}>
                No guest reviews yet. Reviews from verified guests will appear here once bookings are completed.
              </Text>
            </View>
          )}
        </View>

        {/* Bottom Spacer for buttons */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Bottom Action Buttons */}
      <View style={styles.buttonContainer}>
        {isHost ? (
          <>
            <Pressable
              style={[styles.button, styles.secondaryButton]}
              disabled={!editableId}
              onPress={() =>
                router.push({ pathname: "/(host-tabs)/listings", params: { editListingId: editableId } })
              }
              accessibilityRole="button"
              accessibilityLabel="Edit listing"
            >
              <Text style={[styles.buttonText, styles.secondaryButtonText]}>
                Edit listing
              </Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.primaryButton]}
              onPress={() => router.push("/(host-tabs)/listings")}
            >
              <Text style={[styles.buttonText, styles.primaryButtonText]}>
                My Listings
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable
              style={[styles.button, styles.secondaryButton]}
              onPress={() => router.back()}
            >
              <Text style={[styles.buttonText, styles.secondaryButtonText]}>
                Back
              </Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.primaryButton]}
              onPress={() => console.log("Book property")}
            >
              <Text style={[styles.buttonText, styles.primaryButtonText]}>
                Book Now
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  // Container and layout
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  headerTitleContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#292929",
    textAlign: "center",
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  closeButtonText: {
    fontSize: 24,
    color: "#292929",
  },

  // ScrollView
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },

  // Image section
  imageSection: {
    width: "100%",
    backgroundColor: "#F5F5F5",
    position: "relative",
    overflow: "hidden",
  },
  image: {
    height: "100%",
    backgroundColor: "#F0F0F0",
  },
  imageCounter: {
    position: "absolute",
    bottom: 12,
    right: 12,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  imageCounterText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },

  // Info section
  infoSection: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  titleBlock: {
    marginBottom: 16,
  },
  propertyTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#292929",
    marginBottom: 8,
  },
  location: {
    fontSize: 14,
    color: "#656565",
  },

  // Price block
  priceBlock: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  priceInfo: {
    flex: 1,
  },
  price: {
    fontSize: 24,
    fontWeight: "700",
    color: "#1B1C4B",
    marginBottom: 4,
  },
  priceUnit: {
    fontSize: 14,
    color: "#656565",
  },
  promoRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  promoBadge: { backgroundColor: "#E11D48", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  promoBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800", letterSpacing: 0.3 },
  promoOriginal: { fontSize: 14, color: "#9CA3AF", textDecorationLine: "line-through" },
  promoEnds: { marginTop: 4, fontSize: 12, fontWeight: "600", color: "#E11D48" },
  availabilityBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  availableBadge: {
    backgroundColor: "#E8F5E9",
  },
  unavailableBadge: {
    backgroundColor: "#FFEBEE",
  },
  availabilityText: {
    fontSize: 12,
    fontWeight: "600",
  },
  availableText: {
    color: "#4CAF50",
  },
  unavailableText: {
    color: "#F44336",
  },

  // Details grid
  detailsGrid: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 12,
    backgroundColor: "#F9F9F9",
    borderRadius: 8,
    marginTop: 8,
  },
  detailItem: {
    alignItems: "center",
    flex: 1,
  },
  detailLabel: {
    fontSize: 12,
    color: "#656565",
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 18,
    fontWeight: "600",
    color: "#292929",
  },

  // Sections
  section: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#292929",
    marginBottom: 12,
  },
  sectionContent: {
    fontSize: 14,
    color: "#656565",
    lineHeight: 22,
  },

  // Amenities
  amenitiesContainer: {
    gap: 10,
  },
  amenityItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  amenityCheckmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#010135",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 2,
  },
  checkmark: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  amenityText: {
    fontSize: 14,
    color: "#292929",
    flex: 1,
  },

  // Lists
  listContainer: {
    gap: 12,
  },
  listItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  listDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#010135",
    marginTop: 6,
  },
  listText: {
    fontSize: 14,
    color: "#292929",
    flex: 1,
  },

  // Times container (check-in/check-out)
  timesContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 12,
    backgroundColor: "#F9F9F9",
    borderRadius: 8,
  },
  timeItem: {
    alignItems: "center",
    flex: 1,
  },
  timeLabel: {
    fontSize: 12,
    color: "#656565",
    marginBottom: 4,
  },
  timeValue: {
    fontSize: 16,
    fontWeight: "600",
    color: "#292929",
  },

  // Fees container
  feesContainer: {
    gap: 12,
  },
  feeItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#F9F9F9",
    borderRadius: 8,
  },
  feeLabel: {
    fontSize: 14,
    color: "#656565",
  },
  feeValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#292929",
  },

  // Bottom spacer
  bottomSpacer: {
    height: 20,
  },

  // Buttons container
  buttonContainer: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 24,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
  },
  button: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
  },
  primaryButton: {
    backgroundColor: "#010135",
  },
  secondaryButton: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  primaryButtonText: {
    color: "#FFFFFF",
  },
  secondaryButtonText: {
    color: "#010135",
  },

  // Loading state
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
  },
  loadingText: {
    fontSize: 14,
    color: "#656565",
  },
});

const PreviewVideoPlayer = ({ uri, style }) => {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = true;
  });

  return (
    <VideoView
      player={player}
      style={style}
      contentFit="contain"
      nativeControls={true}
    />
  );
};

export default ListingPreview;
