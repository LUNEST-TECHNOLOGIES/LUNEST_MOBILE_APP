/**
 * Create Listing - Step 7: Pricing
 * Set property price and payment details
 */

import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ShieldCheck,
  X,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import ToastNotification from "../../src/components/common/ToastNotification";
import UnifiedDatePicker from "../../src/components/common/UnifiedDatePicker";
import CancelConfirmationModal from "../../src/components/create-listing/CancelConfirmationModal";
import { useDraftListing } from "../../src/hooks/useDraftListing";
import draftListingService from "../../src/services/draftListingService";
import toastService from "../../src/services/toastService";

// Host earnings preview — mirrors the server's PricingService: the 3% host app
// fee (+7.5% VAT on the fee) applies to rent + service charge only. The caution
// fee is held in escrow and is not part of the host's earnings or fee base.
const toNum = (v) => parseFloat(String(v || "0").replace(/,/g, "")) || 0;
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const hostPreview = (price, serviceCharge) => {
  const taxable = round2(toNum(price) + toNum(serviceCharge));
  const fee = taxable > 0 ? round2((taxable * 3) / 100) : 0;
  const vat = fee > 0 ? round2((fee * 7.5) / 100) : 0;
  return { fee, vat, earnings: round2(Math.max(0, taxable - fee - vat)) };
};
const formatNaira = (n) =>
  Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });


// Icons migrated to Lucide

// Progress Bar Component
const ProgressBar = ({ currentStep, totalSteps }) => {
  return (
    <View style={styles.progressContainer}>
      <View style={styles.progressBars}>
        {Array.from({ length: totalSteps }).map((_, index) => (
          <View
            key={index}
            style={[
              styles.progressSegment,
              index < currentStep
                ? styles.progressFilled
                : styles.progressEmpty,
            ]}
          />
        ))}
      </View>
      <Text style={styles.progressText}>
        {currentStep} of {totalSteps}
      </Text>
    </View>
  );
};

// Pricing Period Options
const PRICING_PERIODS = [
  { id: "night", label: "Per Night" },
  { id: "month", label: "Per Month" },
  { id: "year", label: "Per Year" },
];
const normalizePricingPeriod = (value) => {
  const period = String(value || "").trim().toLowerCase().replace(/^per\s+/i, "");
  if (["night", "nightly"].includes(period)) return "night";
  if (["week", "weekly"].includes(period)) return "week";
  if (["month", "monthly"].includes(period)) return "month";
  if (["year", "yearly", "annual", "annually"].includes(period)) return "year";
  if (["day", "daily"].includes(period)) return "day";
  return period;
};

// Money inputs keep digits in state/draft and show thousands separators (1,250,000).
const MAX_AMOUNT_DIGITS = 12;
const toDigits = (value) => String(value ?? "").replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "").slice(0, MAX_AMOUNT_DIGITS);
const formatAmount = (value) => {
  const digits = toDigits(value);
  return digits ? Number(digits).toLocaleString("en-US") : "";
};
const validDiscountDates = (start, end) => {
  if (!start || !end) return false;
  const startDay = new Date(start); startDay.setHours(0, 0, 0, 0);
  const endDay = new Date(end); endDay.setHours(0, 0, 0, 0);
  return endDay >= startDay;
};
const dateOnly = (date) => date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}` : null;

const Pricing = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const draftId = params.draftId || null;
  const { draftData, saveDraftData } = useDraftListing();
  const effectiveIntent = ((draftData?.intent || params.intent || "rent") + "").toLowerCase();
  const isSaleMode = effectiveIntent === "sale" || effectiveIntent === "sell";

  // Initialize with empty/default values
  const [price, setPrice] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState(""); // Deselected by default - required
  const [securityDeposit, setSecurityDeposit] = useState("");
  const [serviceCharge, setServiceCharge] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [acceptRefund, setAcceptRefund] = useState(null); // Force explicit selection
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountPercent, setDiscountPercent] = useState("");
  const [discountStartDate, setDiscountStartDate] = useState(null);
  const [discountEndDate, setDiscountEndDate] = useState(null);
  const [discountDatePicker, setDiscountDatePicker] = useState(null);
  const [showCancelModal, setShowCancelModal] = useState(false);

  // Toast Notification state
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState("SUCCESS");

  // Subscribe to toast service
  useEffect(() => {
    const unsubscribe = toastService.subscribe(({ message, type }) => {
      setToastMessage(message);
      setToastType(type);
      setToastVisible(true);
    });
    return unsubscribe;
  }, []);
  // Fields the host changed on this screen; saved draft values never overwrite them.
  const touched = useRef(new Set());

  // Fill every untouched field from the draft whenever it loads or refreshes from
  // the server, so saved pricing is never lost to a partial local copy.
  useEffect(() => {
    if (!draftData) return;

    const cleanNumStr = (val) => {
      if (val === undefined || val === null || val === "") return "";
      const clean = String(val).replace(/[^0-9.]/g, "");
      return clean && !isNaN(Number(clean)) && Number(clean) > 0 ? clean : "";
    };
    const firstNum = (...vals) => vals.map(cleanNumStr).find(Boolean) || "";

    const priceValue = firstNum(draftData.price, draftData.propertyPrice?.price);
    const securityValue = firstNum(
      draftData.securityDeposit, draftData.cautionFee,
      draftData.propertyPrice?.securityDeposit, draftData.propertyPrice?.cautionFee
    );
    const serviceValue = firstNum(draftData.serviceCharge);
    const periodValue = normalizePricingPeriod(draftData.pricingPeriod || draftData.propertyPrice?.frequency || draftData.propertyPrice?.pricingPeriod);
    const keep = (field) => !touched.current.has(field);

    if (priceValue && keep("price")) {
      if (isSaleMode) setSalePrice((cur) => cur || priceValue);
      else setPrice((cur) => cur || priceValue);
    }
    if (periodValue && keep("pricingPeriod")) setSelectedPeriod((cur) => cur || periodValue);
    if (securityValue && keep("securityDeposit")) setSecurityDeposit((cur) => cur || securityValue);
    if (serviceValue && keep("serviceCharge")) setServiceCharge((cur) => cur || serviceValue);
    if (typeof draftData.acceptRefund === "boolean" && keep("acceptRefund")) setAcceptRefund(draftData.acceptRefund);
    const offer = draftData.discountOffer || {};
    if (keep("discountOffer")) {
      setDiscountEnabled(offer.enabled === true);
      setDiscountPercent(offer.percentage != null ? String(offer.percentage) : "");
      setDiscountStartDate(offer.startDate ? new Date(offer.startDate) : null);
      setDiscountEndDate(offer.endDate ? new Date(offer.endDate) : null);
    }
  }, [draftData, effectiveIntent, isSaleMode]);


  // Auto-save function
  const updatePricing = (updates) => {
    Object.keys(updates).forEach((field) => touched.current.add(field));
    const finalUpdates = { ...updates, currentStep: 7 };
    if (updates.securityDeposit !== undefined) finalUpdates.cautionFee = updates.securityDeposit;


    if (updates.price !== undefined) {
      if (isSaleMode) {
        setSalePrice(updates.price);
      } else {
        setPrice(updates.price);
      }
    }
    if (updates.pricingPeriod !== undefined) {
      updates.pricingPeriod = normalizePricingPeriod(updates.pricingPeriod);
      finalUpdates.pricingPeriod = updates.pricingPeriod;
      setSelectedPeriod(updates.pricingPeriod);
    }
    if (updates.securityDeposit !== undefined)
      setSecurityDeposit(updates.securityDeposit);
    if (updates.serviceCharge !== undefined)
      setServiceCharge(updates.serviceCharge);
    if (updates.acceptRefund !== undefined)
      setAcceptRefund(updates.acceptRefund);
    if (updates.discountOffer !== undefined) {
      const offer = updates.discountOffer || {};
      setDiscountEnabled(offer.enabled === true);
      setDiscountPercent(offer.percentage != null ? String(offer.percentage) : "");
      setDiscountStartDate(offer.startDate ? new Date(offer.startDate) : null);
      setDiscountEndDate(offer.endDate ? new Date(offer.endDate) : null);
    }

    saveDraftData(finalUpdates);
  };

  // Read touched refs only when a save action is invoked, not during render.
  const getSavedRentalPricing = () => ({
    price: touched.current.has("price")
      ? price
      : (price || toDigits(draftData?.price ?? draftData?.propertyPrice?.price ?? "")),
    pricingPeriod: touched.current.has("pricingPeriod")
      ? selectedPeriod
      : (selectedPeriod || normalizePricingPeriod(draftData?.pricingPeriod || draftData?.propertyPrice?.frequency || draftData?.propertyPrice?.pricingPeriod)),
  });

  const handleClose = () => {
    setShowCancelModal(true);
  };

  const handleCancelConfirm = async () => {
    // Save as draft before dismissing
    try {
      const finalDraftId =
        (draftData && draftData.draftId) ||
        draftId ||
        draftListingService.generateDraftId();

      const savedRentalPricing = getSavedRentalPricing();
      await saveDraftData({
        price: isSaleMode ? salePrice : savedRentalPricing.price,
        pricingPeriod: savedRentalPricing.pricingPeriod,
        securityDeposit,
        cautionFee: securityDeposit,
        serviceCharge,
        acceptRefund,
        discountOffer: { enabled: discountEnabled, percentage: Number(discountPercent) || 0, startDate: dateOnly(discountStartDate), endDate: dateOnly(discountEndDate) },
        currentStep: 7,
        draftId: finalDraftId,
      });

      setShowCancelModal(false);
      if (router.canDismiss()) router.dismissAll();
      router.replace("/(host-tabs)/listings?filter=drafts&showDraftSaved=true");
    } catch (error) {
      console.error("Error saving draft on close:", error);
      setShowCancelModal(false);
      if (router.canDismiss()) router.dismissAll();
      router.replace("/(host-tabs)/listings?filter=drafts&showDraftSaved=true");
    }
  };

  const handleCancelDismiss = () => {
    setShowCancelModal(false);
  };

  const handleBack = async () => {
    // Navigate back with current params to preserve data
    const finalDraftId =
      (draftData && draftData.draftId) ||
      draftId ||
      draftListingService.generateDraftId();

    const savedRentalPricing = getSavedRentalPricing();
    // Existing listing edits wait for the local draft write before navigating.
    await saveDraftData({
      price: isSaleMode ? salePrice : savedRentalPricing.price,
      pricingPeriod: savedRentalPricing.pricingPeriod,
      securityDeposit,
      cautionFee: securityDeposit,
      serviceCharge,
      acceptRefund,
      discountOffer: { enabled: discountEnabled, percentage: Number(discountPercent) || 0, startDate: dateOnly(discountStartDate), endDate: dateOnly(discountEndDate) },
      currentStep: 7,
      draftId: finalDraftId,
    }, { background: !draftData?.isEditing });

    router.replace({
      pathname: "/create-listing/photos",
      params: { draftId: finalDraftId },
    });
  };

  const handleNext = async () => {
    // Validate price
    const priceValue = isSaleMode ? salePrice : price;
    if (!priceValue) {
      toastService.showError("Please enter a price for your property.");
      return;
    }

    // Validate pricing period for rentals
    if (!isSaleMode && !selectedPeriod) {
      toastService.showError("Please select a pricing period (per night, month, or year).");
      return;
    }

    if (!isSaleMode && typeof acceptRefund !== "boolean") {
      toastService.showError("Please select a cancellation and refund policy.");
      return;
    }
    if (Number(priceValue.replace(/,/g, "")) <= 0) {
      toastService.showError("Please enter a price greater than zero.");
      return;
    }

    if (!isSaleMode && discountEnabled) {
      const percent = Number(discountPercent);
      if (!Number.isInteger(percent) || percent < 1 || percent > 90) {
        toastService.showError("Choose a discount between 1% and 90%.");
        return;
      }
      if (!validDiscountDates(discountStartDate, discountEndDate)) {
        toastService.showError("Choose a valid promo start and end date.");
        return;
      }
    }

    const finalDraftId =
      (draftData && draftData.draftId) ||
      draftId ||
      draftListingService.generateDraftId();

    // OPTIMIZATION: Trigger save in background and navigate immediately
    await saveDraftData({
      price: priceValue,
      pricingPeriod: selectedPeriod,
      securityDeposit,
      cautionFee: securityDeposit,
      serviceCharge,
      acceptRefund,
      discountOffer: { enabled: discountEnabled, percentage: Number(discountPercent) || 0, startDate: dateOnly(discountStartDate), endDate: dateOnly(discountEndDate) },
      currentStep: 7,
      draftId: finalDraftId,
    }, { background: !draftData?.isEditing });

    router.push({
      pathname: "/create-listing/availability",
      params: { draftId: finalDraftId },
    });
  };

  const handlePriceChange = (value) => {
    updatePricing({ price: toDigits(value) });
  };

  const isValid =
    isSaleMode
      ? Number(salePrice.replace(/,/g, "")) > 0
      : Number(price.replace(/,/g, "")) > 0 && selectedPeriod.length > 0 && typeof acceptRefund === "boolean" && (!discountEnabled || (Number(discountPercent) >= 1 && Number(discountPercent) <= 90 && validDiscountDates(discountStartDate, discountEndDate)));
  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Create a Listing</Text>
        <Pressable style={styles.closeButton} onPress={handleClose}>
          <X size={24} color="#000000" />
        </Pressable>
      </View>

      {/* Progress Bar */}
      <ProgressBar currentStep={7} totalSteps={10} />

      {/* Content */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
      >
        <Text style={styles.sectionTitle}>Set your pricing</Text>

        {isSaleMode ? (
          // Sale Price
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Sale Price *</Text>
            <View style={styles.priceInputContainer}>
              <Text style={styles.currencySymbol}>₦</Text>
              <TextInput
                style={styles.priceInput}
                placeholder="0"
                placeholderTextColor="#999999"
                value={formatAmount(salePrice)}
                onChangeText={(v) => handlePriceChange(v, false)}
                keyboardType="number-pad"
              />
            </View>
          </View>
        ) : (
          <>
            {/* Rental Price */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Rental Price *</Text>
              <View style={styles.priceInputContainer}>
                <Text style={styles.currencySymbol}>₦</Text>
                <TextInput
                  style={styles.priceInput}
                  placeholder="0"
                  placeholderTextColor="#999999"
                  value={formatAmount(price)}
                  onChangeText={(v) => handlePriceChange(v, false)}
                  keyboardType="number-pad"
                />
              </View>
            </View>

            {/* Pricing Period */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Pricing Period *</Text>
              <View style={styles.periodOptions}>
                {PRICING_PERIODS.map((period) => (
                  <Pressable
                    key={period.id}
                    style={[
                      styles.periodOption,
                      selectedPeriod === period.id &&
                        styles.periodOptionSelected,
                    ]}
                    onPress={() => updatePricing({ pricingPeriod: period.id })}
                  >
                    <Text
                      style={[
                        styles.periodText,
                        selectedPeriod === period.id &&
                          styles.periodTextSelected,
                      ]}
                    >
                      {period.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Security Deposit */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Security Deposit/Caution Fee (Refundable)</Text>
              <View style={styles.priceInputContainer}>
                <Text style={styles.currencySymbol}>₦</Text>
                <TextInput
                  style={styles.priceInput}
                  placeholder="0"
                  placeholderTextColor="#999999"
                  value={formatAmount(securityDeposit)}
                  onChangeText={(v) =>
                    updatePricing({ securityDeposit: toDigits(v) })
                  }
                  keyboardType="number-pad"
                />
              </View>
              {/* Refundability Notice */}
              <View style={styles.noticeContainer}>
                <Text style={styles.noticeText}>
                  💡 This deposit is fully refundable if no damages occur. It will be returned within 1-5 business days after checkout, subject to property inspection.
                </Text>
              </View>
            </View>

            {/* Service Charge */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Service Charge (Optional)</Text>
              <View style={styles.priceInputContainer}>
                <Text style={styles.currencySymbol}>₦</Text>
                <TextInput
                  style={styles.priceInput}
                  placeholder="0"
                  placeholderTextColor="#999999"
                  value={formatAmount(serviceCharge)}
                  onChangeText={(v) =>
                    updatePricing({ serviceCharge: toDigits(v) })
                  }
                  keyboardType="number-pad"
                />
              </View>
            </View>

            <View style={styles.discountCard}>
              <Pressable
                style={styles.discountToggleRow}
                accessibilityRole="switch"
                accessibilityState={{ checked: discountEnabled }}
                onPress={() => {
                  const enabled = !discountEnabled;
                  updatePricing({ discountOffer: { enabled, percentage: Number(discountPercent) || 0, startDate: dateOnly(discountStartDate), endDate: dateOnly(discountEndDate) } });
                }}
              >
                <View style={styles.discountCopy}>
                  <Text style={styles.discountTitle}>Offer a limited-time discount</Text>
                  <Text style={styles.discountHint}>Set a promo rate and the dates it applies.</Text>
                </View>
                <View style={[styles.switchTrack, discountEnabled && styles.switchTrackOn]}>
                  <View style={[styles.switchThumb, discountEnabled && styles.switchThumbOn]} />
                </View>
              </Pressable>
              {discountEnabled && (
                <View style={styles.discountFields}>
                  <Text style={styles.inputLabel}>Discount percentage</Text>
                  <View style={styles.discountPercentRow}>
                    <TextInput
                      style={styles.discountPercentInput}
                      value={discountPercent}
                      onChangeText={(value) => updatePricing({ discountOffer: { enabled: true, percentage: value.replace(/[^0-9]/g, "").slice(0, 2), startDate: dateOnly(discountStartDate), endDate: dateOnly(discountEndDate) } })}
                      placeholder="10"
                      keyboardType="number-pad"
                      maxLength={2}
                      accessibilityLabel="Discount percentage"
                    />
                    <Text style={styles.percentMark}>% off</Text>
                  </View>
                  <Text style={styles.inputLabel}>Promo period</Text>
                  <View style={styles.discountDatesRow}>
                    <Pressable style={styles.discountDateButton} onPress={() => setDiscountDatePicker("start")}>
                      <Text style={styles.discountDateLabel}>Starts</Text>
                      <Text style={styles.discountDateValue}>{discountStartDate ? discountStartDate.toLocaleDateString() : "Choose date"}</Text>
                    </Pressable>
                    <Pressable style={styles.discountDateButton} onPress={() => setDiscountDatePicker("end")}>
                      <Text style={styles.discountDateLabel}>Ends</Text>
                      <Text style={styles.discountDateValue}>{discountEndDate ? discountEndDate.toLocaleDateString() : "Choose date"}</Text>
                    </Pressable>
                  </View>
                  {Number(discountPercent) > 0 && Number(price) > 0 && (
                    <Text style={styles.discountPreview}>
                      Promo price: ₦{formatNaira(Number(price) * (1 - Number(discountPercent) / 100))} per {selectedPeriod || "period"}
                    </Text>
                  )}
                </View>
              )}
            </View>

            {/* Accept Cancellation/Refund Policy */}
            <View style={styles.inputGroup}>
              <View style={styles.policyHeader}>
                <Text style={styles.inputLabel}>Cancellation & Refund Policy *</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {acceptRefund === null ? "Required" : acceptRefund ? "Standard" : "No Refund"}
                  </Text>
                </View>
              </View>

              <Text style={styles.policyIntroduction}>
                By default, Lunest supports a flexible cancellation and refund policy to ensure trust. However, you can choose to opt-out for this specific listing.
              </Text>
              
              <View style={styles.policyOptions}>
                <Pressable
                  style={[
                    styles.policyItem,
                    acceptRefund && styles.policyItemSelected
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: acceptRefund === true }}
                  onPress={() => updatePricing({ acceptRefund: true })}
                >
                  <View style={[styles.radio, acceptRefund && styles.radioSelected]}>
                    {acceptRefund && <View style={styles.radioInner} />}
                  </View>
                  <View style={styles.policyContent}>
                    <Text style={[styles.policyTitle, acceptRefund && styles.policyTitleSelected]}>
                      Accept Standard Policy (Recommended)
                    </Text>
                    <Text style={styles.policyDescription}>
                      Allows guests to cancel per LUNEST&apos;s standard refund timeline. Your earnings are safely held in escrow until the check-in date.
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  style={[
                    styles.policyItem,
                    acceptRefund === false && styles.policyItemSelected
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: acceptRefund === false }}
                  onPress={() => updatePricing({ acceptRefund: false })}
                >
                  <View style={[styles.radio, acceptRefund === false && styles.radioSelected]}>
                    {acceptRefund === false && <View style={styles.radioInner} />}
                  </View>
                  <View style={styles.policyContent}>
                    <Text style={[styles.policyTitle, acceptRefund === false && styles.policyTitleSelected]}>
                      No Refund / 2-Hour Buffer Credit
                    </Text>
                    <Text style={styles.policyDescription}>
                      Earnings are credited to your available balance 2 hours after the check-in time or immediately after guests confirm check-in. Guests are not eligible for automatic refunds.
                    </Text>
                  </View>
                </Pressable>
              </View>

              {/* Policy Warning */}
              <View style={[styles.noticeContainer, acceptRefund === false && { backgroundColor: '#FFF5F5', borderLeftColor: '#EF4444' }]}>
                <Text style={[styles.noticeText, acceptRefund === false && { color: '#9B2C2C' }]}>
                  {acceptRefund === null
                    ? "Choose a policy to continue. Your selection will be shown to guests before booking."
                    : acceptRefund
                      ? "Guests can request refunds under the standard cancellation policy."
                      : "Guests will see this as a non-refundable listing. Earnings follow the check-in release rules above."}
                </Text>
              </View>
            </View>
          </>
        )}

        {/* Preview */}
        <View style={styles.previewCard}>
          <Text style={styles.previewTitle}>Price Preview</Text>
          <View style={styles.previewRow}>
            <Text style={styles.previewLabel}>
              {isSaleMode ? "Sale Price" : `Price per ${selectedPeriod}`}
            </Text>
            <Text style={styles.previewValue}>
              ₦{isSaleMode ? salePrice || "0" : price || "0"}
            </Text>
          </View>
          {!isSaleMode && securityDeposit && (
            <View style={styles.previewRow}>
              <Text style={styles.previewLabel}>Security Deposit/Caution Fee</Text>
              <Text style={styles.previewValue}>₦{securityDeposit}</Text>
            </View>
          )}
          {!isSaleMode && serviceCharge && (
            <View style={styles.previewRow}>
              <Text style={styles.previewLabel}>Service Charge</Text>
              <Text style={styles.previewValue}>₦{serviceCharge}</Text>
            </View>
          )}
          {/* App Charge & VAT breakdown */}
          {!isSaleMode && price && (
            <>
              <View
                style={[
                  styles.previewRow,
                  {
                    borderTopWidth: 1,
                    borderTopColor: "#E5E5E5",
                    paddingTop: 10,
                    marginTop: 5,
                  },
                ]}
              >
                <Text style={styles.previewLabel}>App Charge (3%)</Text>
                <Text style={[styles.previewValue, { color: "#EF4444" }]}>
                  -₦
                  {formatNaira(hostPreview(price, serviceCharge).fee)}
                </Text>
              </View>

              <View style={styles.previewRow}>
                <Text style={styles.previewLabel}>VAT on App Charge (7.5%)</Text>
                <Text style={[styles.previewValue, { color: "#EF4444" }]}>
                  -₦
                  {formatNaira(hostPreview(price, serviceCharge).vat)}
                </Text>
              </View>

              <View
                style={[
                  styles.previewRow,
                  {
                    borderTopWidth: 2,
                    borderTopColor: "#000",
                    paddingTop: 10,
                    marginTop: 5,
                  },
                ]}
              >
                <Text style={[styles.previewLabel, { fontWeight: "700" }]}>
                  Net Earnings
                </Text>
                <Text
                  style={[
                    styles.previewValue,
                    { fontWeight: "700", color: "#22C55E" },
                  ]}
                >
                  ₦
                  {formatNaira(hostPreview(price, serviceCharge).earnings)}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* LUNEST Host App Fee Notice */}
        <View style={styles.feeNoticeBox}>
          <View style={styles.feeNoticeHeader}>
            <ShieldCheck size={18} color="#010135" />
            <Text style={styles.feeNoticeTitle}>LUNEST Host Service Fee</Text>
          </View>
          <Text style={styles.feeNoticeDescription}>
            LUNEST charges an app fee of 3% for connecting hosts with verified guests, providing secure escrow payouts, automated booking management, and 24/7 host support.
          </Text>
        </View>
      </ScrollView>

      {/* Footer Buttons */}
      <View style={styles.footer}>
        <Pressable style={styles.backButton} onPress={handleBack}>
          <Text style={styles.backButtonText}>Back</Text>
        </Pressable>
        <Pressable
          style={[styles.nextButton, !isValid && styles.nextButtonDisabled]}
          onPress={handleNext}
          disabled={!isValid}
        >
          <Text
            style={[
              styles.nextButtonText,
              !isValid && styles.nextButtonTextDisabled,
            ]}
          >
            Next
          </Text>
        </Pressable>
      </View>

      {/* Cancel Confirmation Modal */}
      <CancelConfirmationModal
        visible={showCancelModal}
        onCancel={handleCancelConfirm}
        onContinue={handleCancelDismiss}
        onClose={handleCancelDismiss}
      />

      <UnifiedDatePicker
        visible={!!discountDatePicker}
        value={discountDatePicker === "start" ? discountStartDate : discountEndDate}
        minimumDate={discountDatePicker === "end" ? (discountStartDate || new Date()) : new Date()}
        title={discountDatePicker === "start" ? "Promo starts" : "Promo ends"}
        onChange={(date) => {
          const next = new Date(date);
          if (discountDatePicker === "start") {
            setDiscountStartDate(next);
            const updates = { enabled: true, percentage: Number(discountPercent) || 0, startDate: dateOnly(next), endDate: dateOnly(discountEndDate) };
            saveDraftData({ discountOffer: updates, currentStep: 7 });
          } else {
            setDiscountEndDate(next);
            const updates = { enabled: true, percentage: Number(discountPercent) || 0, startDate: dateOnly(discountStartDate), endDate: dateOnly(next) };
            saveDraftData({ discountOffer: updates, currentStep: 7 });
          }
        }}
        onClose={() => setDiscountDatePicker(null)}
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    position: "relative",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "500",

    color: "#000000",
    textAlign: "center",
  },
  closeButton: {
    position: "absolute",
    right: 20,
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  closeButtonBg: {
    position: "absolute",
    width: 40,
    zIndex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F5F5F5",
  },
  progressContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  progressBars: {
    flexDirection: "row",
    gap: 8,
    flex: 1,
    marginRight: 15,
  },
  progressSegment: {
    height: 5,
    flex: 1,
    borderRadius: 2,
  },
  progressFilled: {
    backgroundColor: "#0E2F5D",
  },
  progressEmpty: {
    backgroundColor: "#20A4FF",
  },
  progressText: {
    fontSize: 12,
    fontWeight: "700",

    color: "#000000",
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 30,
    paddingBottom: 20,
    gap: 25,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",

    color: "#000000",
  },
  inputGroup: {
    gap: 10,
  },
  discountCard: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 16, padding: 16, backgroundColor: "#FFFFFF", gap: 16 },
  discountToggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  discountCopy: { flex: 1, gap: 4 },
  discountTitle: { color: "#010135", fontSize: 15, fontWeight: "700" },
  discountHint: { color: "#64748B", fontSize: 12, lineHeight: 18 },
  switchTrack: { width: 48, height: 28, borderRadius: 16, backgroundColor: "#CBD5E1", padding: 3, justifyContent: "center" },
  switchTrackOn: { backgroundColor: "#010135", alignItems: "flex-end" },
  switchThumb: { width: 22, height: 22, borderRadius: 12, backgroundColor: "#FFFFFF" },
  switchThumbOn: { alignSelf: "flex-end" },
  discountFields: { gap: 10 },
  discountPercentRow: { height: 48, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 10, flexDirection: "row", alignItems: "center", paddingHorizontal: 12 },
  discountPercentInput: { flex: 1, fontSize: 18, color: "#010135", paddingVertical: 8 },
  percentMark: { fontSize: 15, fontWeight: "700", color: "#475569" },
  discountDatesRow: { flexDirection: "row", gap: 10 },
  discountDateButton: { flex: 1, minHeight: 58, justifyContent: "center", gap: 4, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  discountDateLabel: { fontSize: 11, color: "#64748B" },
  discountDateValue: { fontSize: 13, fontWeight: "600", color: "#010135" },
  discountPreview: { color: "#047857", fontSize: 13, fontWeight: "700" },
  inputLabel: {
    fontSize: 14,
    fontWeight: "500",

    color: "#292929",
  },
  priceInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E5E5",
    backgroundColor: "#FAFAFA",
    paddingHorizontal: 16,
  },
  currencySymbol: {
    fontSize: 20,
    fontWeight: "700",

    color: "#292929",
    marginRight: 8,
  },
  priceInput: {
    flex: 1,
    height: "100%",
    paddingVertical: 0,
    fontSize: 20,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
    textAlignVertical: "center",

    color: "#000000",
  },
  periodOptions: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
  },
  periodOption: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E5E5E5",
    backgroundColor: "#FAFAFA",
  },
  periodOptionSelected: {
    borderColor: "#010135",
    backgroundColor: "#F0F4FF",
  },
  periodText: {
    fontSize: 14,
    fontWeight: "500",

    color: "#666666",
  },
  periodTextSelected: {
    color: "#010135",
    fontWeight: "600",
  },
  previewCard: {
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    padding: 16,
    gap: 12,
    marginTop: 10,
  },
  previewTitle: {
    fontSize: 14,
    fontWeight: "600",

    color: "#000000",
  },
  previewRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  previewLabel: {
    fontSize: 14,

    color: "#666666",
  },
  previewValue: {
    fontSize: 16,
    fontWeight: "600",

    color: "#000000",
  },
  footer: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: Platform.OS === "android" ? 48 : 20,
    gap: 20,
    backgroundColor: "#FFFFFF",
  },
  backButton: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: "#010135",
    justifyContent: "center",
    alignItems: "center",
  },
  backButtonText: {
    fontSize: 16,
    fontWeight: "700",

    color: "#000000",
  },
  nextButton: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#010135",
    justifyContent: "center",
    alignItems: "center",
  },
  nextButtonDisabled: {
    backgroundColor: "#CCCCCC",
  },
  nextButtonText: {
    fontSize: 16,
    fontWeight: "700",

    color: "#FFFFFF",
  },
  nextButtonTextDisabled: {
    color: "#999999",
  },
  noticeContainer: {
    backgroundColor: "#F0F9FF",
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
    borderLeftWidth: 3,
    borderLeftColor: "#010135",
  },
  noticeText: {
    fontSize: 12,
    color: "#4A5568",
    lineHeight: 16,
    flexWrap: 'wrap',
  },
  policyIntroduction: {
    fontSize: 13,
    color: '#666',
    lineHeight: 18,
    marginBottom: 10,
    fontStyle: 'italic',
  },
  policyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  policyOptions: {
    gap: 12,
  },
  policyItem: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    backgroundColor: '#FAFAFA',
    gap: 12,
  },
  policyItemSelected: {
    borderColor: '#010135',
    backgroundColor: '#F0F4FF',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#999',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  radioSelected: {
    borderColor: '#010135',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#010135',
  },
  policyContent: {
    flex: 1,
  },
  policyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#292929',
    marginBottom: 4,
  },
  policyTitleSelected: {
    color: '#010135',
  },
  policyDescription: {
    fontSize: 12,
    color: '#666',
    lineHeight: 16,
  },
  badge: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#010135',
    textTransform: 'uppercase',
  },
  feeNoticeBox: {
    marginTop: 16,
    marginBottom: 20,
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  feeNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  feeNoticeTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#010135',
  },
  feeNoticeDescription: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
});

export default Pricing;
