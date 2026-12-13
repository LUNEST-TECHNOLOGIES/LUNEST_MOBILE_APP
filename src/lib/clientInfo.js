import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Who is calling: platform, device model, OS version, app version and whether it is
 * the installed web app. Sent with API requests (so signed-in sessions show the real
 * device instead of "Unknown Device") and with every app event.
 * No personal device names are read (e.g. "Tayo's iPhone").
 */

let Device = null;
try {
  // Native module: present in Expo Go and new store builds; older builds simply skip it.
  Device = require("expo-device");
} catch {
  Device = null;
}

const ascii = (value, max = 80) =>
  String(value ?? "")
    .replace(/[^\x20-\x7E]/g, "")
    .trim()
    .slice(0, max);

function webDetails() {
  if (typeof navigator === "undefined") return {};
  const ua = navigator.userAgent || "";
  let model = "";
  let os = "";
  let m;
  if ((m = ua.match(/iPhone OS (\d+)[_.](\d+)/))) { model = "iPhone"; os = `iOS ${m[1]}.${m[2]}`; }
  else if ((m = ua.match(/iPad;.*OS (\d+)[_.](\d+)/))) { model = "iPad"; os = `iOS ${m[1]}.${m[2]}`; }
  else if ((m = ua.match(/Android (\d+(?:\.\d+)?)/))) { model = "Android phone"; os = `Android ${m[1]}`; }
  else if (/Macintosh/.test(ua)) { model = "Mac"; os = "macOS"; }
  else if (/Windows/.test(ua)) { model = "Windows PC"; os = "Windows"; }
  const browser = /EdgA?\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  let installed = false;
  try {
    installed = window.matchMedia?.("(display-mode: standalone)")?.matches || navigator.standalone === true;
  } catch { /* ignore */ }
  return { model, os, browser, installed };
}

let cached = null;

export function getClientInfo() {
  if (cached) return cached;
  const appVersion = Constants.expoConfig?.version || "1.0.0";
  if (Platform.OS === "web") {
    const w = webDetails();
    cached = {
      platform: "web",
      model: ascii(w.model),
      os: ascii(w.os),
      browser: w.browser,
      installed: !!w.installed,
      appVersion,
      app: ascii(`LUNEST ${w.installed ? "web app" : "website"} (${w.browser})`),
    };
    return cached;
  }
  const os = `${Platform.OS === "ios" ? "iOS" : "Android"} ${Device?.osVersion || Platform.Version || ""}`;
  let updateId = "";
  let channel = "";
  try {
    const Updates = require("expo-updates");
    updateId = Updates.updateId || "";
    channel = Updates.channel || "";
  } catch { /* ignore */ }
  cached = {
    platform: Platform.OS,
    model: ascii(Device?.modelName || (Device?.manufacturer ? `${Device.manufacturer} phone` : "")),
    os: ascii(os),
    appVersion,
    updateId: ascii(updateId, 40),
    channel: ascii(channel, 20),
    expoGo: Constants.appOwnership === "expo",
    app: ascii(`LUNEST app ${appVersion}`),
  };
  return cached;
}

/** Headers for API requests (ASCII only, short). */
export function clientHeaders() {
  const c = getClientInfo();
  const h = { "X-Client-Platform": c.platform, "X-Client-App": c.app };
  if (c.model) h["X-Client-Device"] = c.model;
  const osVersion = c.os.replace(/^[A-Za-z]+\s*/, ""); // the server adds "iOS"/"Android" itself
  if (osVersion) h["X-Client-OS"] = osVersion;
  return h;
}
