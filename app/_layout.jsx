import "../src/lib/pressableStyleFix";
import "../src/lib/webAlertFix";
import inactivityTimeoutService from "../src/services/inactivityTimeoutService";
import { restoreOfflineQueries } from "../src/lib/offlineQueries";
import BootScreen from "../src/components/common/BootScreen";
import { useWebsiteAnalytics } from "../src/hooks/useWebsiteAnalytics";
import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AccountStatusProvider, UserModeProvider, ProductTourProvider } from "../src/context";
import { ProductTourOverlay } from "../src/components/tour";
import { useReferralTracker } from "../src/hooks/useReferralTracker";
import OfflineBanner from "../src/components/common/OfflineBanner";
import GlobalToast from "../src/components/common/GlobalToast";
import WebAlertHost from "../src/components/common/WebAlertHost";
import { startAppEvents } from "../src/services/appEvents";
import { instrumentServices } from "../src/services/eventInstrumentation";
import AppUpdatePrompt from "../src/components/common/AppUpdatePrompt";
import AnnouncementModal from "../src/components/common/AnnouncementModal";
import DeletionLockGate from "../src/components/common/DeletionLockGate";
import ErrorBoundary from "../src/components/common/ErrorBoundary";
import apiClient from "../src/services/apiClient";
import authService from "../src/services/authService";
import PwaInstallPrompt from "../src/components/pwa/PwaInstallPrompt";
import CookieConsentBanner from "../src/components/pwa/CookieConsentBanner";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "../src/lib/queryClient";
import * as SystemUI from "expo-system-ui";
import { installNetworkErrorLogging } from "../src/utils/networkErrorLogging";
import { preloadIconFonts, waitForIconFonts } from "../src/lib/iconFonts";

// Verify env is loaded
console.log("[App] Environment Check:");
console.log("[App] EXPO_PUBLIC_API_URL =", process.env.EXPO_PUBLIC_API_URL);
console.log(
  "[App] EXPO_PUBLIC_API_TIMEOUT =",
  process.env.EXPO_PUBLIC_API_TIMEOUT,
);

installNetworkErrorLogging();

// Start loading icon fonts immediately (retries on a flaky dev-server link).
preloadIconFonts();

// White root view so native glass bars never sample a dark window during transitions
SystemUI.setBackgroundColorAsync("#FFFFFF").catch(() => {});

export default function RootLayout() {
  useWebsiteAnalytics();
  const [isLoading, setIsLoading] = useState(true);
  const startupPromise = useRef(null);
  const startupGeneration = useRef(0);
  const wasAuthenticated = useRef(false); // Track if user was previously logged in
  const router = useRouter();
  const segments = useSegments();

  // Capture referral deep links on app launch
  useReferralTracker();

  // Check onboarding and auth status on app launch
  useEffect(() => {
    if (Platform.OS === "web") document.getElementById("lunest-web-boot")?.remove();
    checkAppStatus();
    startAppEvents();
    instrumentServices();
  }, []);

  // Handle navigation based on onboarding and auth status
  useEffect(() => {
    if (isLoading) return;

    const inIndex = segments.length === 0 || segments[0] === "index";
    const inOnboarding = segments[0] === "onboarding";
    const inAuth =
      segments[0] === "login" ||
      segments[0] === "signup" ||
      segments[0] === "forgot-password" ||
      segments[0] === "verify-code" ||
      segments[0] === "reset-password";
    const inTabs = segments[0] === "(tabs)";
    const inHostTabs = segments[0] === "(host-tabs)";

    // Let the index page handle initial routing
    if (inIndex) return;

    // Re-check auth status when navigating to tabs
    const checkAndNavigate = async () => {
      await restoreOfflineQueries();
      const loggedIn = await authService.hasLocalSession();

      if (loggedIn) {
        // User is logged in - go to home if on auth/onboarding screens
        wasAuthenticated.current = true;
        if (inAuth || inOnboarding) {
          router.replace("/(tabs)");
        }
      } else {
        // User is NOT logged in
        if (inTabs || inHostTabs) {
          // Was previously authenticated - session expired
          if (wasAuthenticated.current) {
            wasAuthenticated.current = false;
            Alert.alert(
              "Session Expired",
              "Your session has expired. Please log in again.",
              [{ text: "OK" }],
            );
          }
          // Redirect to login (not onboarding) for returning users
          router.replace("/login");
        } else if (!inOnboarding && !inAuth) {
          // Not on onboarding or auth screens, go to onboarding for new users
          router.replace("/onboarding");
        }
      }
    };

    checkAndNavigate();
  }, [isLoading, segments]);

  const checkAppStatus = async () => {
    const generation = ++startupGeneration.current;
    startupPromise.current = null;

    // Safety net: always proceed after 4 s even if the config server is slow.
    // apiClient and authService already have hard-coded fallback URLs, so the
    // app functions fine without a successful getBaseURL() call.
    const proceedTimer = setTimeout(() => {
      if (startupGeneration.current === generation) {
        setIsLoading(false);
      }
    }, 4000);

    try {
      await Promise.all([apiClient.initialize(), authService.initialize(), waitForIconFonts()]);
    } catch (error) {
      console.warn("[App] Startup init error — using fallback URLs:", error?.message);
    } finally {
      clearTimeout(proceedTimer);
      if (startupGeneration.current === generation) {
        setIsLoading(false);
        restoreOfflineQueries().catch(() => {});
      }
    }
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }} onTouchStart={() => inactivityTimeoutService.recordUserActivity()}>
      <QueryClientProvider client={queryClient}>
        <ErrorBoundary>
          <UserModeProvider>
            <AccountStatusProvider>
              <SafeAreaProvider>
                <OfflineBanner />
                {isLoading ? (
                  <BootScreen />
                ) : (
                  <ProductTourProvider>
                    <Stack
                      screenOptions={{
                        headerShown: false,
                      }}
                    >
                      <Stack.Screen name="index" options={{ headerShown: false }} />
                      <Stack.Screen name="onboarding" options={{ headerShown: false }} />
                      <Stack.Screen name="signup" options={{ headerShown: false }} />
                      <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
                      <Stack.Screen name="verify-code" options={{ headerShown: false }} />
                      <Stack.Screen name="reset-password" options={{ headerShown: false }} />
                      <Stack.Screen name="login" options={{ headerShown: false }} />
                      <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
                      <Stack.Screen name="(host-tabs)" options={{ gestureEnabled: false }} />
                      <Stack.Screen name="+not-found" options={{ headerShown: false }} />
                      <Stack.Screen name="landlord-request" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="host-request-pending" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="property-details" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="select-booking-details" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="booking-details" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="booking-summary" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="booking-confirmation" options={{ presentation: "transparentModal", headerShown: false, animationEnabled: true }} />
                      <Stack.Screen name="pay-with-wallet" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="transaction-detail" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="full-details" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="host-information" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="personal-info-edit" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="referrals" options={{ presentation: "card", headerShown: false }} />
                      <Stack.Screen name="modal" options={{ presentation: "modal", headerShown: false }} />
                    </Stack>
                    <ProductTourOverlay />
                    <AnnouncementModal />
                    <PwaInstallPrompt />
                  </ProductTourProvider>
                )}
                <CookieConsentBanner />
                <GlobalToast />
                <WebAlertHost />
                <AppUpdatePrompt />
                <DeletionLockGate />
              </SafeAreaProvider>
            </AccountStatusProvider>
          </UserModeProvider>
        </ErrorBoundary>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
