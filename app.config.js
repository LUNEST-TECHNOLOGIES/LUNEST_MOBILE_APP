// Dynamic app config - reads secrets from environment variables at build time
// This prevents sensitive keys from being committed to source control.
// Set EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in your .env.local or EAS secrets.
const baseConfig = require('./app.json').expo;

const googleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '';

if (!googleMapsApiKey) {
  console.warn('[app.config] EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is not set. Maps will not work.');
}

module.exports = {
  expo: {
    ...baseConfig,
    android: {
      ...baseConfig.android,
      config: {
        googleMaps: {
          apiKey: googleMapsApiKey,
        },
      },
    },
  },
};
