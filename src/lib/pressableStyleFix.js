import { Platform, Pressable } from "react-native";

/**
 * NativeWind (react-native-css-interop 0.2.x) wraps Pressable on iOS/Android.
 * On this React Native version the wrapper turns a function style,
 * style={({ pressed }) => [...]}, into an empty object, so those buttons and
 * cards lose their background, radius and size (e.g. "Book in style").
 *
 * No Pressable in the app uses className, so render Pressable unwrapped.
 * Must run before the first render: imported first in app/_layout.jsx.
 */
if (Platform.OS !== "web") {
  // Register NativeWind's components now, so its own later require is a no-op
  // and cannot add the Pressable wrapper back.
  require("react-native-css-interop/dist/runtime/components");
  const { interopComponents } = require("react-native-css-interop/dist/runtime/api");
  interopComponents.delete(Pressable);
}
