// Dynamic app config: app.json is the base (passed in as `config`); secrets come from the environment.
// Set EXPO_PUBLIC_GOOGLE_MAPS_API_KEY in .env.local for local builds and as an EAS environment variable for store builds.
module.exports = ({ config }) => {
  const googleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '';
  if (!googleMapsApiKey) {
    console.warn('[app.config] EXPO_PUBLIC_GOOGLE_MAPS_API_KEY is not set. Maps will not work.');
  }
  return {
    ...config,
    android: {
      ...config.android,
      config: {
        ...(config.android?.config || {}),
        googleMaps: { apiKey: googleMapsApiKey },
      },
    },
  };
};
