module.exports = function (api) {
  const isProduction = process.env.NODE_ENV === 'production' || process.env.EXPO_PUBLIC_APP_ENV === 'production';
  // Cache per mode, so a dev cache can never leak console output into a production bundle.
  api.cache.using(() => isProduction);
  return {
    presets: [
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
    plugins: [
      'react-native-reanimated/plugin',
      // Production (store builds, OTA updates, web/PWA): strip every console call, errors included —
      // error logs can carry API responses, tokens or personal details.
      ...(isProduction ? ['transform-remove-console'] : []),
    ],
  };
};
