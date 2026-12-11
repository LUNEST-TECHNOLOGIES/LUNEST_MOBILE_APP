import Constants from "expo-constants";

/**
 * Mobile app configuration — single source of truth.
 * Automatically resolves Production vs Development based on EXPO_PUBLIC_APP_ENV or __DEV__.
 */
const IS_PRODUCTION =
  process.env.EXPO_PUBLIC_APP_ENV === "production" ||
  (typeof __DEV__ !== "undefined" && !__DEV__);

const GOOGLE_MAPS_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || "";

const ANDROID_PACKAGE =
  Constants.expoConfig?.android?.package || "app.lunest.mobile";

const DEV_CONFIG = {
  APP_SCHEME: "lunestmobile",
  // In dev, the backend URL (where /join/:refCode is hosted)
  REFERRAL_DOMAIN:
    process.env.EXPO_PUBLIC_API_URL || "https://api.lunest.app",
  ANDROID_PACKAGE,
  IOS_STORE_ID: "0000000000",
  GOOGLE_MAPS_API_KEY: GOOGLE_MAPS_KEY,
};

const PROD_CONFIG = {
  APP_SCHEME: "lunestmobile",
  REFERRAL_DOMAIN: "https://lunest.app",
  ANDROID_PACKAGE,
  IOS_STORE_ID: "0000000000",
  GOOGLE_MAPS_API_KEY: GOOGLE_MAPS_KEY,
};

export const APP_CONFIG = IS_PRODUCTION ? PROD_CONFIG : DEV_CONFIG;

export default APP_CONFIG;
