/**
 * Create Listing - Step 8: Availability
 * Set property availability and booking settings
 */

import { format } from "date-fns";
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  X
} from "lucide-react-native";
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from '../../src/components/Button';
import ToastNotification from '../../src/components/common/ToastNotification';
import CancelConfirmationModal from '../../src/components/create-listing/CancelConfirmationModal';
import {
  baseStyles,
  footerStyles,
  headerStyles,
  infoBoxStyles,
  progressStyles,
  scrollStyles,
  textStyles,
  toggleStyles
} from '../../src/constants/styles';
import { COLORS } from '../../src/constants/theme';
import { useDraftListing } from '../../src/hooks/useDraftListing';
import draftListingService from '../../src/services/draftListingService';
import toastService from '../../src/services/toastService';
import { formatAdditionalRules, HOUSE_RULES, toHouseRuleSelection } from '../../src/utils/houseRules';

// House Rules options

// Time Options
const CHECK_IN_OPTIONS = [
  { value: "12:00 PM", label: "12:00 PM" },
  { value: "02:00 PM", label: "02:00 PM", recommended: true },
  { value: "04:00 PM", label: "04:00 PM" },
];

const CHECK_OUT_OPTIONS = [
  { value: "10:00 AM", label: "10:00 AM" },
  { value: "11:00 AM", label: "11:00 AM", recommended: true },
  { value: "12:00 PM", label: "12:00 PM" },
];

// Icons migrated to Lucide

// Progress Bar Component
const ProgressBar = ({ currentStep, totalSteps }) => {
  return (
    <View style={progressStyles.container}>
      <View style={progressStyles.barsContainer}>
        {Array.from({ length: totalSteps }).map((_, index) => (
          <View
            key={index}
            style={[
              progressStyles.segment,
              index < currentStep ? progressStyles.segmentFilled : progressStyles.segmentEmpty,
            ]}
          />
        ))}
      </View>
      <Text style={progressStyles.text}>{currentStep} of {totalSteps}</Text>
    </View>
  );
};

const Availability = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const draftId = params.draftId || null;
  const { draftData, saveDraftData } = useDraftListing();
  
  // Initialize with empty/default values
  const [instantBooking, setInstantBooking] = useState(true);
  const [minStay, setMinStay] = useState('1');
  const [maxStay, setMaxStay] = useState('30');
  const [advanceNotice, setAdvanceNotice] = useState('1');
  const [availableNow, setAvailableNow] = useState(true);
  const [availabilityStatus, setAvailabilityStatus] = useState('available'); // 'available' or 'booked'
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [checkInTime, setCheckInTime] = useState("02:00 PM"); // Default Recommended Option
  const [checkOutTime, setCheckOutTime] = useState("11:00 AM"); // Default Recommended Option
  const [selectedRules, setSelectedRules] = useState([]);
  const [additionalRules, setAdditionalRules] = useState('');
  const [initialLoadDone, setInitialLoadDone] = useState(false);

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

  // Load draft data on mount
  useEffect(() => {
    if (draftData && !initialLoadDone) {
      if (draftData.instantBooking !== undefined) {
        setInstantBooking(draftData.instantBooking !== false && draftData.instantBooking !== 'false');
      }
      if (draftData.minStay) setMinStay(String(draftData.minStay));
      if (draftData.maxStay) setMaxStay(String(draftData.maxStay));
      if (draftData.advanceNotice) setAdvanceNotice(String(draftData.advanceNotice));
      if (draftData.availableNow !== undefined) {
        setAvailableNow(draftData.availableNow !== false && draftData.availableNow !== 'false');
      }
      if (draftData.availabilityStatus) {
        setAvailabilityStatus(draftData.availabilityStatus);
      }

      // Check-in Time Restoration
      if (draftData.checkInTime) {
        const val = String(draftData.checkInTime);
        if (CHECK_IN_OPTIONS.some((o) => o.value === val)) {
          setCheckInTime(val);
        } else if (val.includes("12:00") || val.includes("12 PM")) {
          setCheckInTime("12:00 PM");
        } else if (val.includes("04:00") || val.includes("4:00") || val.includes("4 PM")) {
          setCheckInTime("04:00 PM");
        } else if (val.includes("02:00") || val.includes("2:00") || val.includes("2 PM")) {
          setCheckInTime("02:00 PM");
        } else {
          setCheckInTime(val);
        }
      }

      // Check-out Time Restoration
      if (draftData.checkOutTime) {
        const val = String(draftData.checkOutTime);
        if (CHECK_OUT_OPTIONS.some((o) => o.value === val)) {
          setCheckOutTime(val);
        } else if (val.includes("10:00") || val.includes("10 AM")) {
          setCheckOutTime("10:00 AM");
        } else if (val.includes("12:00") || val.includes("12 PM")) {
          setCheckOutTime("12:00 PM");
        } else if (val.includes("11:00") || val.includes("11 AM")) {
          setCheckOutTime("11:00 AM");
        } else {
          setCheckOutTime(val);
        }
      }

      // House Rules & Regulations Restoration
      const { ids, custom } = toHouseRuleSelection(draftData.houseRules || draftData.regulations);
      setSelectedRules(ids);
      const savedAdditional = String(draftData.additionalRules || "");
      const existingLines = formatAdditionalRules(savedAdditional).map((line) => line.toLowerCase());
      const missingCustom = custom.filter((rule) => !existingLines.includes(rule.toLowerCase()));
      setAdditionalRules(
        [savedAdditional.trim(), ...missingCustom.map((rule) => `• ${rule}`)].filter(Boolean).join("\n"),
      );

      setInitialLoadDone(true);
    }
  }, [draftData, initialLoadDone]);

  // Keep the rules box in step with the saved draft (e.g. a newer copy from the
  // server) until the host starts typing; their edits always win.
  const rulesTouched = useRef(false);
  const savedAdditionalRules = draftData?.additionalRules;
  const savedRuleSource = draftData?.houseRules || draftData?.regulations;
  useEffect(() => {
    if (rulesTouched.current || savedAdditionalRules === undefined) return;
    const savedAdditional = String(savedAdditionalRules || "");
    const { custom } = toHouseRuleSelection(savedRuleSource);
    const existingLines = formatAdditionalRules(savedAdditional).map((line) => line.toLowerCase());
    const missingCustom = custom.filter((rule) => !existingLines.includes(rule.toLowerCase()));
    setAdditionalRules([savedAdditional.trim(), ...missingCustom.map((rule) => `• ${rule}`)].filter(Boolean).join("\n"));
  }, [savedAdditionalRules, savedRuleSource]);

  const updateAdditionalRules = (text) => {
    rulesTouched.current = true;
    setAdditionalRules(text);
    saveDraftData({ additionalRules: text, currentStep: 8 }, { background: true });
  };

  // Toggle house rule selection
  const toggleRule = (ruleId) => {
    setSelectedRules((prev) => {
      const newRules = prev.includes(ruleId)
        ? prev.filter((id) => id !== ruleId)
        : [...prev, ruleId];

      // Auto-save all availability fields when rules change
      const finalDraftId = (draftData && draftData.draftId) || draftId;
      saveDraftData({
        instantBooking,
        minStay,
        maxStay,
        advanceNotice,
        availableNow: availabilityStatus === "available",
        availabilityStatus,
        checkInTime,
        checkOutTime,
        houseRules: newRules,
        regulations: newRules,
        additionalRules,
        currentStep: 8,
        draftId: finalDraftId,
      });

      return newRules;
    });
  };

  // Auto-save function
  const updateAvailability = (updates) => {
    const finalDraftId = (draftData && draftData.draftId) || draftId;
    const finalUpdates = {
      instantBooking: updates.instantBooking !== undefined ? updates.instantBooking : instantBooking,
      minStay: updates.minStay !== undefined ? updates.minStay : minStay,
      maxStay: updates.maxStay !== undefined ? updates.maxStay : maxStay,
      advanceNotice: updates.advanceNotice !== undefined ? updates.advanceNotice : advanceNotice,
      availableNow: updates.availableNow !== undefined ? updates.availableNow : (availabilityStatus === "available"),
      availabilityStatus: updates.availabilityStatus !== undefined ? updates.availabilityStatus : availabilityStatus,
      checkInTime: updates.checkInTime !== undefined ? updates.checkInTime : checkInTime,
      checkOutTime: updates.checkOutTime !== undefined ? updates.checkOutTime : checkOutTime,
      houseRules: updates.houseRules !== undefined ? updates.houseRules : selectedRules,
      regulations: updates.houseRules !== undefined ? updates.houseRules : selectedRules,
      additionalRules: updates.additionalRules !== undefined ? updates.additionalRules : additionalRules,
      currentStep: 8,
      draftId: finalDraftId,
    };

    if (updates.instantBooking !== undefined) setInstantBooking(updates.instantBooking);
    if (updates.minStay !== undefined) setMinStay(updates.minStay);
    if (updates.maxStay !== undefined) setMaxStay(updates.maxStay);
    if (updates.advanceNotice !== undefined) setAdvanceNotice(updates.advanceNotice);
    if (updates.availableNow !== undefined) setAvailableNow(updates.availableNow);
    if (updates.availabilityStatus !== undefined) setAvailabilityStatus(updates.availabilityStatus);
    if (updates.checkInTime !== undefined) setCheckInTime(updates.checkInTime);
    if (updates.checkOutTime !== undefined) setCheckOutTime(updates.checkOutTime);

    saveDraftData(finalUpdates);
  };

  const handleClose = () => {
    setShowCancelModal(true);
  };

  const handleCancelConfirm = async () => {
    try {
      const finalDraftId = (draftData && draftData.draftId) || draftId || draftListingService.generateDraftId();

      await saveDraftData({
        instantBooking,
        minStay,
        maxStay,
        advanceNotice,
        availableNow: availabilityStatus === "available",
        availabilityStatus,
        checkInTime,
        checkOutTime,
        houseRules: selectedRules,
        regulations: selectedRules,
        additionalRules,
        currentStep: 8,
        draftId: finalDraftId,
      });

      setShowCancelModal(false);
      router.dismissAll();
      router.replace('/(host-tabs)/listings?filter=drafts&showDraftSaved=true');
    } catch (error) {
      console.error('Error saving draft:', error);
      setShowCancelModal(false);
      router.dismissAll();
      router.replace('/(host-tabs)/listings?filter=drafts&showDraftSaved=true');
    }
  };

  const handleCancelDismiss = () => {
    setShowCancelModal(false);
  };

  const handleBack = async () => {
    const finalDraftId = (draftData && draftData.draftId) || draftId || draftListingService.generateDraftId();

    await saveDraftData({
      instantBooking,
      minStay,
      maxStay,
      advanceNotice,
      availableNow: availabilityStatus === "available",
      availabilityStatus,
      checkInTime,
      checkOutTime,
      houseRules: selectedRules,
      regulations: selectedRules,
      additionalRules,
      currentStep: 8,
      draftId: finalDraftId,
    }, { background: true });

    router.replace({
      pathname: '/create-listing/pricing',
      params: { draftId: finalDraftId },
    });
  };

  const handleNext = async () => {
    if (checkInTime && checkOutTime && checkInTime === checkOutTime) {
      toastService.showError('Check-in and check-out times cannot be the same. Please select different times.');
      return;
    }

    const finalDraftId = (draftData && draftData.draftId) || draftId || draftListingService.generateDraftId();

    await saveDraftData({
      instantBooking,
      minStay,
      maxStay,
      advanceNotice,
      availableNow: availabilityStatus === 'available',
      availabilityStatus,
      houseRules: selectedRules,
      regulations: selectedRules,
      additionalRules,
      checkInTime: checkInTime || '02:00 PM',
      checkOutTime: checkOutTime || '11:00 AM',
      currentStep: 8,
      draftId: finalDraftId,
    }, { background: true });

    router.push({
      pathname: '/create-listing/terms-agreement',
      params: { draftId: finalDraftId },
    });
  };

  return (
    <SafeAreaView style={baseStyles.container} edges={['top']}>
      {/* Header */}
      <View style={headerStyles.container}>
        <Text style={headerStyles.title}>Create a Listing</Text>
        <Pressable style={headerStyles.closeButton} onPress={handleClose}>
          <X size={24} color="#000000" />
        </Pressable>
      </View>

      {/* Progress Bar */}
      <ProgressBar currentStep={8} totalSteps={10} />

      {/* Content */}
      {/* Content + buttons move above the keyboard so the rules box can be scrolled to while typing */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={scrollStyles.container}
        contentContainerStyle={scrollStyles.contentContainer}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        <Text style={textStyles.sectionTitle}>Availability & Rules:</Text>
        <Text style={{ fontSize: 14, fontWeight: '500', color: '#000', marginBottom: 10 }}>Control your calendar and guest experience.</Text>

        {/* Availability Status Toggle */}
        <View style={[toggleStyles.container, { backgroundColor: '#F8F8F8', borderRadius: 10, padding: 15, marginTop: 10 }]}>
          <View style={toggleStyles.infoContainer}>
            <Text style={toggleStyles.label}>Available for Booking</Text>
            <Text style={{ fontSize: 12, color: '#666', marginTop: 2 }}>
              {availabilityStatus === 'available' ? 'Your property is visible to guests' : 'Your property is hidden from search'}
            </Text>
          </View>
          <Switch
            value={availabilityStatus === 'available'}
            onValueChange={(value) => updateAvailability({ availabilityStatus: value ? 'available' : 'booked' })}
            trackColor={{ false: '#E5E5E5', true: COLORS.secondary }}
            thumbColor="#FFFFFF"
          />
        </View>
        
        {/* Instant Booking Toggle */}
        <View style={[toggleStyles.container, { backgroundColor: '#ECF2FF', borderRadius: 10, padding: 15 }]}>
          <View style={toggleStyles.infoContainer}>
            <Text style={toggleStyles.label}>Instant Booking</Text>
          </View>
          <Switch
            value={instantBooking}
            onValueChange={(value) => updateAvailability({ instantBooking: value })}
            trackColor={{ false: '#E5E5E5', true: COLORS.secondary }}
            thumbColor="#FFFFFF"
          />
        </View>

        {/* Check-in / Check-out Times Section */}
        <View style={{
          marginTop: 20,
          borderRadius: 9,
          padding: 15,
          gap: 13,
          backgroundColor: '#fff',
          shadowColor: '#BEBBB7',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.3,
          shadowRadius: 15,
          elevation: 5,
        }}>
          <Text style={[textStyles.label, { marginBottom: 0 }]}>Check-in / Check-out Times</Text>
          <Text style={{ fontSize: 12, color: '#666', marginBottom: 10 }}>
            Set standard times for your guests
          </Text>
          
          {/* Check-in Section */}
          <View style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
               <Text style={{ fontSize: 13, fontWeight: '700', color: '#333' }}>Check-in after</Text>
               <View style={{ marginLeft: 8, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: '#E8F5E9', borderRadius: 4 }}>
                  <Text style={{ fontSize: 10, fontWeight: '600', color: '#2E7D32' }}>Recommended: 2 PM</Text>
               </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {CHECK_IN_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    setCheckInTime(opt.value);
                    saveDraftData({ checkInTime: opt.value });
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    borderRadius: 8,
                    borderWidth: 1.5,
                    borderColor: checkInTime === opt.value ? COLORS.primary : '#E0E0E0',
                    backgroundColor: checkInTime === opt.value ? 'rgba(1, 1, 53, 0.05)' : '#fff',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{
                    fontSize: 13,
                    fontWeight: checkInTime === opt.value ? '700' : '500',
                    color: checkInTime === opt.value ? COLORS.primary : '#616161',
                  }}>{opt.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Check-out Section */}
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
               <Text style={{ fontSize: 13, fontWeight: '700', color: '#333' }}>Check-out before</Text>
               <View style={{ marginLeft: 8, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: '#E8F5E9', borderRadius: 4 }}>
                  <Text style={{ fontSize: 10, fontWeight: '600', color: '#2E7D32' }}>Recommended: 11 AM</Text>
               </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {CHECK_OUT_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    setCheckOutTime(opt.value);
                    saveDraftData({ checkOutTime: opt.value });
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 12,
                    borderRadius: 8,
                    borderWidth: 1.5,
                    borderColor: checkOutTime === opt.value ? COLORS.primary : '#E0E0E0',
                    backgroundColor: checkOutTime === opt.value ? 'rgba(1, 1, 53, 0.05)' : '#fff',
                    alignItems: 'center',
                  }}
                >
                  <Text style={{
                    fontSize: 13,
                    fontWeight: checkOutTime === opt.value ? '700' : '500',
                    color: checkOutTime === opt.value ? COLORS.primary : '#616161',
                  }}>{opt.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* House Rules Section */}
        <View style={{ marginTop: 25 }}>
          <Text style={textStyles.label}>House Rules</Text>
          <Text style={{ fontSize: 13, color: '#666', marginBottom: 15 }}>Select options for your guests</Text>
          
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {HOUSE_RULES.map((rule) => {
              const isSelected = selectedRules.includes(rule.id);
              return (
                <Pressable
                  key={rule.id}
                  onPress={() => toggleRule(rule.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected }}
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    borderRadius: 20,
                    borderWidth: 1.5,
                    borderColor: isSelected ? '#010135' : '#DADADA',
                    backgroundColor: isSelected ? 'rgba(1, 1, 53, 0.08)' : '#FFFFFF',
                  }}
                >
                  <Text style={{
                    fontSize: 13,
                    fontWeight: '500',
                    color: isSelected ? '#010135' : '#333',
                  }}>
                    {rule.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Additional Rules Input */}
          <View style={{ marginTop: 20 }}>
            <Text style={textStyles.label}>Additional Rules (Optional)</Text>
            <TextInput
              style={{
                borderWidth: 1,
                borderColor: '#DADADA',
                borderRadius: 10,
                padding: 15,
                minHeight: 100,
                textAlignVertical: 'top',
                fontSize: 14,
                color: '#333',
                marginTop: 8,
                backgroundColor: '#fff',
              }}
              placeholder="Add any other rules guests should know about..."
              placeholderTextColor="#999"
              multiline
              scrollEnabled={false}
              maxLength={8000}
              value={additionalRules}
              onChangeText={updateAdditionalRules}
            />
            <View style={rulesToolStyles.toolbar}>
              <Pressable
                style={rulesToolStyles.toolButton}
                onPress={() => {
                  const trimmed = additionalRules.replace(/\s+$/, "");
                  updateAdditionalRules(trimmed ? `${trimmed}\n• ` : "• ");
                }}
                accessibilityRole="button"
                accessibilityLabel="Add a new rule line"
              >
                <Text style={rulesToolStyles.toolText}>+ New rule</Text>
              </Pressable>
              <Pressable
                style={rulesToolStyles.toolButton}
                onPress={() =>
                  updateAdditionalRules(
                    formatAdditionalRules(additionalRules).map((rule) => `• ${rule}`).join("\n"),
                  )
                }
                disabled={!additionalRules.trim()}
                accessibilityRole="button"
                accessibilityLabel="Tidy up rule formatting"
              >
                <Text style={[rulesToolStyles.toolText, !additionalRules.trim() && { opacity: 0.4 }]}>
                  Tidy up
                </Text>
              </Pressable>
              <Text style={rulesToolStyles.counter}>{additionalRules.length}/1000</Text>
            </View>
            {formatAdditionalRules(additionalRules).length > 0 && (
              <View style={rulesToolStyles.preview}>
                <Text style={rulesToolStyles.previewTitle}>Guests will see</Text>
                {formatAdditionalRules(additionalRules).map((rule, index) => (
                  <View key={index} style={rulesToolStyles.previewRow}>
                    <View style={rulesToolStyles.previewDot} />
                    <Text style={rulesToolStyles.previewText}>{rule}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Info Note */}
        <View style={infoBoxStyles.warning}>
          <Text style={infoBoxStyles.warningText}>
            💡 You can always update your availability later from your dashboard
          </Text>
        </View>
      </ScrollView>

      {/* Footer Buttons */}
      <View style={footerStyles.container}>
        <View style={baseStyles.flex1}>
          <Button
            variant="secondary"
            onPress={handleBack}
          >
            Back
          </Button>
        </View>
        <View style={baseStyles.flex1}>
          <Button
            variant="primary"
            onPress={handleNext}
          >
            Next
          </Button>
        </View>
      </View>
      </KeyboardAvoidingView>

      {/* Cancel Confirmation Modal */}
      <CancelConfirmationModal
        visible={showCancelModal}
        onCancel={handleCancelConfirm}
        onContinue={handleCancelDismiss}
        onClose={handleCancelDismiss}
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

export default Availability;

const rulesToolStyles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  toolButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DADADA',
    backgroundColor: '#F7F8FA',
    minHeight: 36,
    justifyContent: 'center',
  },
  toolText: { fontSize: 13, fontWeight: '600', color: '#010135' },
  counter: { marginLeft: 'auto', fontSize: 12, color: '#8A8F98' },
  preview: { marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: '#F7F8FA', gap: 6 },
  previewTitle: { fontSize: 12, fontWeight: '700', color: '#596174', marginBottom: 2 },
  previewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  previewDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#010135', marginTop: 7 },
  previewText: { flex: 1, fontSize: 13, lineHeight: 19, color: '#26304A' },
});
