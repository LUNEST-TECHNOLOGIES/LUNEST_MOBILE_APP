import { Alert, Platform } from "react-native";

export const WEB_ALERT_EVENT = "lunest-web-alert";

/** React Native Web's Alert.alert is a no-op; forward calls to the app dialog. */
if (Platform.OS === "web" && typeof window !== "undefined") {
  Alert.alert = (title, message, buttons, options) => {
    const event = new window.CustomEvent(WEB_ALERT_EVENT, {
      detail: {
        title: title || "",
        message: message || "",
        buttons: Array.isArray(buttons) ? buttons : [],
        cancelable: options?.cancelable !== false,
        onDismiss: options?.onDismiss,
      },
    });
    window.dispatchEvent(event);
  };
}
