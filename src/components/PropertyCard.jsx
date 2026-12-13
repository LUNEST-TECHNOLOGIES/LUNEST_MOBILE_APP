import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  Dimensions,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Image from "./shared/ListingImage";
import configService from "../services/configService";
import { resolveImageUrlSync } from "../utils/imageUtils";
import { toCardThumbUrl } from "../utils/listingMedia";
import { hideIfRemoved } from "../lib/removedListings";
import { getAmenityIcon } from "../utils/amenityIcons";
import PropertyRating from "./ui/PropertyRating";
import { getActiveDiscount } from "../utils/discountOffer";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
// Calculate card width to fit 2 cards with 16px padding on sides and 12px gap between
// Screen - (leftPadding + rightPadding + gap) / 2 = (screenWidth - 16 - 16 - 12) / 2
const CARD_WIDTH = Math.floor((SCREEN_WIDTH - 44) / 2); // Equal width for all cards
const CARD_HEIGHT = 180;


/**
 * PropertyCard Component
 * Displays a property listing card with image, favorite button, and details
 *
 * @param {string} id - Property ID
 * @param {string} image - Property image URL or require()
 * @param {string} title - Property title/name
 * @param {string} location - Property location
 * @param {number} price - Price per night
 * @param {string} currency - Currency symbol (default: ₦)
 * @param {number} rating - Property rating
 * @param {boolean} isFavorite - Whether property is favorited
 * @param {function} onPress - Callback when card is pressed
 * @param {function} onFavoritePress - Callback when favorite is pressed
 */
// Short amenity label for the one-line row: "Wi-Fi Internet" -> "Wi-Fi", "Walk-in closet" -> "Walk-in".
const shortAmenity = (label) => {
  const first = String(label).trim().split(/\s+/)[0] || "";
  return first.length > 10 ? `${first.slice(0, 9)}…` : first;
};

const PropertyCard = ({
  id,
  image,
  imageFallbacks = [],
  title = "",
  location = "",
  price = 0,
  pricingPeriod = "night",
  discountOffer = null,
  currency = "₦",
  rating = null, // Default to null for unrated properties
  isFavorite = false,
  status = "AVAILABLE", // Add status prop
  bookedUntil = null, // When the current booking ends
  bedrooms = 0,
  bathrooms = 0,
  amenities = [],
  width: customWidth, // ADDED width prop
  onPress,
  onFavoritePress,
}) => {
  const [localFavorite, setLocalFavorite] = useState(isFavorite);
  const favorite = onFavoritePress ? isFavorite : localFavorite;
  const [imageIndex, setImageIndex] = useState(0);

  // Sync internal state with prop when it changes (e.g., from bookmarkMap updates)
  useEffect(() => {
    setLocalFavorite(isFavorite);
  }, [isFavorite]);

  // Reset only when the actual photo links change, not when the parent rebuilds
  // the same links as new objects (that made the card reload and flicker).
  const imageKey = [image, ...imageFallbacks]
    .map((item) => (typeof item === "string" ? item : item?.uri || item?.url || String(item ?? "")))
    .join("|");
  useEffect(() => setImageIndex(0), [imageKey]);

  // Get image source - handles string URLs, require(), and null
  // Small card copy first; the original photo stays as the fallback.
  const firstUri = typeof image === "string" ? image : image?.uri;
  const thumb = toCardThumbUrl(firstUri);
  const imageCandidates = [thumb ? { uri: thumb } : null, image, ...imageFallbacks].filter(Boolean);
  const getImageSource = (candidate) => {
    if (!candidate) return null;
    if (typeof candidate === "number") return candidate;
    if (typeof candidate === "string") {
      const uri = resolveImageUrlSync(candidate, configService.getBaseURLSync());
      return uri ? { uri } : null;
    }
    if (candidate.uri) return candidate;
    if (candidate.url || candidate.path || candidate.filename || candidate.fileName) {
      const uri = resolveImageUrlSync(candidate, configService.getBaseURLSync());
      return uri ? { uri } : null;
    }
    return candidate;
  };
  const imageSource = getImageSource(imageCandidates[imageIndex]);

  const handleFavoritePress = () => {
    if (!onFavoritePress) setLocalFavorite(!favorite);
    if (onFavoritePress) {
      onFavoritePress(id, !favorite);
    }
  };

  // Format price with K/M suffixes for large numbers
  const formatPrice = (num) => {
    if (num >= 1000000) {
      const millions = num / 1000000;
      return millions % 1 === 0 ? `${millions}M` : `${millions.toFixed(1)}M`;
    }
    if (num >= 1000) {
      const thousands = num / 1000;
      return thousands % 1 === 0 ? `${thousands}K` : `${thousands.toFixed(1)}K`;
    }
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  };

  const periodLabel = (() => {
    const period = String(pricingPeriod || "night").trim().toLowerCase();
    if (period.includes("year") || period.includes("annual")) return "/year";
    if (period.includes("month")) return "/month";
    if (period.includes("week")) return "/week";
    if (period.includes("day")) return "/day";
    return "/night";
  })();
  const activeDiscount = getActiveDiscount(discountOffer);
  const displayedPrice = activeDiscount ? Math.round(Number(price) * (1 - activeDiscount.percentage / 100)) : price;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.container, 
        { width: customWidth || CARD_WIDTH }, // USE customWidth if provided
        pressed && styles.pressed
      ]}
      onPress={onPress}
    >
      {/* Property Image - Only render if image exists */}
      <View style={styles.imageBackground}>
        {imageSource ? (
          <Image
            source={imageSource}
            style={styles.image}
            contentFit="cover"
            priority="high"
            transition={200}
            cachePolicy="memory-disk"
            onError={() => setImageIndex((index) => Math.min(index + 1, imageCandidates.length))}
          />
        ) : (
          <View style={[styles.image, styles.noImageContainer]}>
             <Ionicons name="image-outline" size={30} color="#BDC3C7" />
          </View>
        )}

        {/* Overlay Content */}
        {activeDiscount && (
          <View style={styles.promoBadge}>
            <Text style={styles.promoBadgeText}>{activeDiscount.percentage}% OFF</Text>
          </View>
        )}
        {/* Booked Status Badge overlaying the image */}
        {status === "BOOKED" && (
          <View style={styles.bookedBadgeContainer}>
            <Text style={styles.bookedBadgeText}>
              {bookedUntil
                ? `Booked till ${new Date(bookedUntil).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                : "Booked"}
            </Text>
          </View>
        )}

        {/* Favorite Button with Semi-transparent Background */}
        <View style={styles.favoriteContainer}>
          <Pressable
            style={styles.favoriteButton}
            onPress={handleFavoritePress}
          >
            <Ionicons
              name={favorite ? "heart" : "heart-outline"}
              size={18}
              color={favorite ? "#FF5A5F" : "#FFFFFF"}
            />
          </Pressable>
        </View>
      </View>

      {/* Property Details */}
      <View style={styles.detailsContainer}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>

        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={12} color="#7C7C7C" />
          <Text style={styles.location} numberOfLines={1}>
            {location}
          </Text>
        </View>

        {/* Property Details - Bedroom, Bathroom, Amenities */}
        <View style={styles.propertyDetailsRow}>
          {Number(bedrooms) > 0 && (
            <View style={styles.detailItem}>
              {(() => {
                const Icon = getAmenityIcon("bedroom");
                return <Icon size={12} color="#4B5563" strokeWidth={2.5} />;
              })()}
              <Text style={styles.detailText} numberOfLines={1}>{bedrooms} bed</Text>
            </View>
          )}
          {Number(bathrooms) > 0 && (
            <View style={styles.detailItem}>
              {(() => {
                const Icon = getAmenityIcon("bathroom");
                return <Icon size={12} color="#4B5563" strokeWidth={2.5} />;
              })()}
              <Text style={styles.detailText} numberOfLines={1}>{bathrooms} bath</Text>
            </View>
          )}
          
          {/* Key Amenities (Show first 1) */}
          {Array.isArray(amenities) && amenities.slice(0, 1).map((amenity, index) => {
             const label = typeof amenity === 'object' ? (amenity.label || amenity.name || "") : String(amenity);
             if (!label) return null;
             const IconComponent = getAmenityIcon(label);
             return (
               <View key={index} style={[styles.detailItem, styles.detailItemShrink]}>
                 <IconComponent size={12} color="#4B5563" strokeWidth={2.5} />
                 <Text style={[styles.detailText, styles.detailTextShrink]} numberOfLines={1}>{shortAmenity(label)}</Text>
               </View>
             );
          })}
        </View>

        <View style={styles.bottomRow}>
          <Text style={styles.price}>
            {currency}
            {activeDiscount ? <Text style={styles.originalPrice}>{formatPrice(price)} </Text> : null}
            {formatPrice(displayedPrice)}
            <Text style={styles.perNight}>{periodLabel}</Text>
          </Text>

          <PropertyRating
            rating={rating}
            variant="compact"
            size={12}
          />
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    width: CARD_WIDTH,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    marginRight: 0, // Remove margin, use gap in parent
    marginLeft: 0,
    // Subtle elevation, same on iOS, Android and web. No overflow: hidden here,
    // or the shadow is clipped; the image area rounds its own top corners.
    boxShadow: "0px 2px 10px rgba(16, 24, 40, 0.08)",
    // Subtle border for better differentiation (iOS & Android)
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.06)",
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  imageBackground: {
    width: "100%",
    height: CARD_HEIGHT * 0.6,
    overflow: "hidden",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: "#F5F5F5",
    position: "relative",
  },
  promoBadge: { position: "absolute", top: 9, left: 9, zIndex: 2, backgroundColor: "#E11D48", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  promoBadgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  originalPrice: { color: "#7C7C7C", textDecorationLine: "line-through", fontWeight: "500" },
  image: {
    ...StyleSheet.absoluteFill,
  },
  noImageContainer: {
    backgroundColor: "#E8E8E8", // Gray background when no image
    justifyContent: "center",
    alignItems: "center",
  },
  bookedBadgeContainer: {
    position: "absolute",
    top: 10,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    borderRadius: 8,
    zIndex: 10,
  },
  bookedBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  favoriteContainer: {
    position: "absolute",
    top: 10,
    right: 10,
    borderRadius: 15,
    overflow: "hidden",
  },
  favoriteButton: {
    width: 30,
    height: 30,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    borderRadius: 15,
  },
  detailsContainer: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
    // Same height whether the title takes one line or two
    minHeight: 84,
    justifyContent: "space-between",
    flex: 1, // Let it fill remaining space
  },
  title: {
    fontSize: 13,
    fontWeight: "600",
    color: "#292929",
    // Fixed line height so two lines always take the same space
    lineHeight: 17,
    minHeight: 34, // 17 * 2
    maxHeight: 34, // never more than 2 lines
    flexShrink: 1, // Allow text to shrink/wrap
    flexWrap: "wrap",
    width: "100%",
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  location: {
    fontSize: 11,
    color: "#7C7C7C",
    flex: 1,
  },
  propertyDetailsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
    // One straight line: never wrap, the amenity label shrinks instead
    flexWrap: "nowrap",
    overflow: "hidden",
  },
  detailItemShrink: {
    flexShrink: 1,
    minWidth: 0,
  },
  detailTextShrink: {
    flexShrink: 1,
  },
  detailItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    // Removed background and padding as per user request
    paddingVertical: 2,
  },
  detailText: {
    fontSize: 10,
    fontWeight: '600',
    color: "#4B5563",
  },
  bottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 2,
  },
  price: {
    fontSize: 13,
    fontWeight: "700",
    color: "#010135",
  },
  perNight: {
    fontSize: 10,
    fontWeight: "400",
    color: "#7C7C7C",
  },
});

export default hideIfRemoved(PropertyCard);
