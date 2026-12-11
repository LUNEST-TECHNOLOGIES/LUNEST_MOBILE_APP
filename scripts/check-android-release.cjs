/**
 * Android & Google Play Release Readiness Verification Script
 * Verifies app.json, eas.json, config/services, SDK APIs, and security rules.
 */
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

// 1. Validate app.json Android & Play Store configuration
const appJson = JSON.parse(read("app.json"));
const expo = appJson.expo;
assert.strictEqual(expo.name, "LUNEST", "App display name must be LUNEST");
assert.strictEqual(expo.android?.package, "app.lunest.mobile", "android.package must be app.lunest.mobile");
assert.ok(Number.isInteger(expo.android?.versionCode) && expo.android.versionCode >= 1, "android.versionCode must be >= 1");
assert.ok(expo.android?.config?.googleMaps?.apiKey, "android.config.googleMaps.apiKey must be configured for react-native-maps");

const buildGradlePath = path.join(root, "android/app/build.gradle");
const buildGradle = fs.existsSync(buildGradlePath)
  ? fs.readFileSync(buildGradlePath, "utf8")
  : null;
if (buildGradle) {
  assert.ok(buildGradle.includes("applicationId 'app.lunest.mobile'"), "build.gradle applicationId must match app.lunest.mobile");
}

const perms = expo.android?.permissions || [];
const blocked = expo.android?.blockedPermissions || [];
const restrictedPerms = [
  "android.permission.READ_MEDIA_IMAGES",
  "android.permission.READ_MEDIA_VIDEO",
  "android.permission.READ_MEDIA_AUDIO",
  "android.permission.RECORD_AUDIO",
  "android.permission.WRITE_EXTERNAL_STORAGE",
  "android.permission.SYSTEM_ALERT_WINDOW",
];
for (const p of restrictedPerms) {
  assert.ok(!perms.includes(p) && !perms.includes(p.replace("android.permission.", "")), `Restricted/unused permission ${p} should not be in android.permissions`);
  assert.ok(blocked.includes(p), `Restricted/unused permission ${p} should be in android.blockedPermissions`);
}
assert.ok(perms.includes("android.permission.POST_NOTIFICATIONS"), "POST_NOTIFICATIONS should be declared for Android 13+");

const pluginNames = (expo.plugins || []).map((p) => (Array.isArray(p) ? p[0] : p));
assert.ok(!pluginNames.includes("expo-media-library"), "Unused expo-media-library plugin should be removed");
assert.ok(!pluginNames.includes("expo-audio"), "Unused expo-audio plugin should be removed");
assert.ok(pluginNames.includes("expo-notifications"), "expo-notifications plugin must be configured");
assert.ok(pluginNames.includes("expo-image-picker"), "expo-image-picker plugin must be configured");

// 2. Validate eas.json production & preview environment variables
const easJson = JSON.parse(read("eas.json"));
for (const profileName of ["preview", "production"]) {
  const env = easJson.build?.[profileName]?.env || {};
  assert.strictEqual(env.EXPO_PUBLIC_API_URL, "https://api.lunest.app", `${profileName} must set EXPO_PUBLIC_API_URL`);
  assert.strictEqual(env.EXPO_PUBLIC_APP_ENV, "production", `${profileName} must set EXPO_PUBLIC_APP_ENV=production`);
}
assert.strictEqual(easJson.build?.production?.android?.buildType, "app-bundle", "production buildType must be app-bundle for Play Store");

// 3. Validate production URL safety and token logging security
const configService = read("src/services/configService.js");
assert.ok(!configService.includes("return Platform.isTV === false"), "isAndroidEmulator must not classify all physical devices as emulators");
const authService = read("src/services/authService.js");
assert.ok(!/console\.log\([^)]*Storing token:",\s*token/.test(authService), "Raw JWT token must never be logged");
assert.ok(!/console\.log\([^)]*Token read back from storage:",\s*storedToken\)/.test(authService), "Raw stored JWT token must never be logged");
const appConfig = read("src/config/appConfig.js");
assert.ok(!appConfig.includes("const IS_PRODUCTION = false"), "IS_PRODUCTION must not be hardcoded to false");

// 4. Validate Expo SDK 54 legacy FileSystem imports and Didit SDK invocation
for (const file of [
  "src/utils/downloadUtils.js",
  "src/screens/booking/BookingConfirmationScreen.jsx",
  "src/screens/payment/TransactionHistoryScreen.jsx",
  "src/screens/payment/TransactionDetailScreen.jsx",
]) {
  const src = read(file);
  assert.ok(src.includes('from "expo-file-system/legacy"'), `${file} must import from expo-file-system/legacy`);
}

const kycScreen = read("src/screens/profile/KYCVerificationScreen.jsx");
assert.ok(kycScreen.includes("diditSdk?.startVerification"), "KYCVerificationScreen must invoke @didit-protocol/sdk-react-native startVerification");
assert.ok(!kycScreen.includes("isUrlApproved"), "KYCVerificationScreen must not trust unsigned URL status params");

// 5. Validate SafeAreaView migration for Android edge-to-edge
for (const routeFile of [
  "app/verify/index.jsx",
  "app/+not-found.jsx",
  "app/(tabs)/+not-found.jsx",
  "app/(host-tabs)/+not-found.jsx",
  "app/create-listing/+not-found.jsx",
]) {
  const src = read(routeFile);
  assert.ok(src.includes("react-native-safe-area-context"), `${routeFile} must use react-native-safe-area-context SafeAreaView`);
}

// 6. Validate modern bottom nav, signup consent, cookie consent, and listing report
const floatingNav = read("src/components/shared/FloatingBottomNav.jsx");
assert.ok(floatingNav.includes("Haptics.selectionAsync"), "FloatingBottomNav should provide native haptic feedback");
assert.ok(floatingNav.includes("env(safe-area-inset-bottom"), "FloatingBottomNav must handle PWA safe-area bottom insets");
assert.ok(floatingNav.includes('accessibilityRole="tab"'), "FloatingBottomNav tabs must expose accessibilityRole=tab");

const signupScreen = read("src/screens/auth/SignupScreen.jsx");
assert.ok(signupScreen.includes("acceptedTerms"), "SignupScreen must require explicit Terms & Privacy consent checkbox");

const analyticsHook = read("src/hooks/useWebsiteAnalytics.js");
assert.ok(analyticsHook.includes("consent !== 'accepted'"), "Website analytics must be gated behind cookie consent");

const propertyDetails = read("src/screens/properties/PropertyDetailsScreen.jsx");
assert.ok(propertyDetails.includes("handleReportListing"), "PropertyDetailsScreen must provide listing/copyright reporting");

// app.json alone does not prove that an existing native project or a Play bundle
// is safe. Local android/ may be older than the Expo configuration; EAS can also
// regenerate it, so report this separately rather than claiming release readiness.
const manifestPath = path.join(root, "android/app/src/main/AndroidManifest.xml");
if (fs.existsSync(manifestPath)) {
  const nativeManifest = fs.readFileSync(manifestPath, "utf8");
  const permissionTags = nativeManifest.match(/<uses-permission\b[^>]*\/>/g) || [];
  const stalePermissions = restrictedPerms.filter((permission) =>
    permissionTags.some((tag) =>
      tag.includes(`android:name="${permission}"`) &&
      !/tools:node=["']remove["']/.test(tag)
    )
  );
  if (stalePermissions.length) {
    console.warn(`WARNING: Local Android manifest still declares blocked permissions: ${stalePermissions.join(", ")}`);
  }
  if (buildGradle && /release\s*\{[\s\S]*?signingConfig\s+signingConfigs\.debug/.test(buildGradle)) {
    console.warn("WARNING: Local Android release uses the debug signing key; do not submit that build to Google Play.");
  }
}
console.log("PASS: Static Android configuration checks passed; native build, signing, device flows, and Play Console requirements remain unverified.");
