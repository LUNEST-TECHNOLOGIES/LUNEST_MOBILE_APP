import { Platform } from "react-native";
import MapViewLib, { Marker, PROVIDER_GOOGLE as GOOGLE } from "react-native-maps";

// iOS (including Expo Go) ships Apple Maps only; requesting Google there raises a native error.
export const PROVIDER_GOOGLE = Platform.OS === "android" ? GOOGLE : undefined;
export { Marker };
export const MapView = MapViewLib;
export default MapViewLib;
