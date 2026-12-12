/**
 * Toast Service
 * Small, decoupled service for UI feedback (Toasts)
 * Does NOT depend on apiClient to avoid circular dependencies
 */

import { TOAST_TYPE } from "../components/common/ToastNotification";

class ToastService {
  constructor() {
    this.listeners = new Set();
  }

  /**
   * Subscribe to toast events
   * @param {Function} callback - Function to call when a toast is triggered
   * @returns {Function} - Unsubscribe function
   */
  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  /**
   * Show a toast notification
   */
  show(message, type = TOAST_TYPE.INFO, duration = 3000) {
    // Accept show({ message, type, duration }) and Error objects too: the
    // toast renders `message` inside <Text>, and an object there crashes the
    // whole app ("Objects are not valid as a React child").
    if (message && typeof message === "object") {
      const obj = message;
      message = obj.message ?? obj.userMessage ?? obj.text ?? "";
      if (obj.type && type === TOAST_TYPE.INFO) type = obj.type;
      if (obj.duration && duration === 3000) duration = obj.duration;
    }
    message = typeof message === "string" ? message : String(message ?? "");
    if (!message.trim()) return;
    this.listeners.forEach((callback) => {
      callback({ message, type, duration });
    });
  }

  showError(message, duration = 4000) {
    this.show(message, TOAST_TYPE.ERROR, duration);
  }

  error(message, duration = 4000) {
    this.showError(message, duration);
  }

  showSuccess(message, duration = 3000) {
    this.show(message, TOAST_TYPE.SUCCESS, duration);
  }

  success(message, duration = 3000) {
    this.showSuccess(message, duration);
  }

  showWarning(message, duration = 3500) {
    this.show(message, TOAST_TYPE.WARNING, duration);
  }

  warning(message, duration = 3500) {
    this.showWarning(message, duration);
  }
  /**
   * Alias for show method to support legacy or alternative naming
   */
  notify(message, type = TOAST_TYPE.INFO, duration = 3000) {
    this.show(message, type, duration);
  }
}

const toastService = new ToastService();
export default toastService;
