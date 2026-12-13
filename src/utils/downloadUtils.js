import { downloadAndShare, fetchAndShareOnWeb, shareBlobOnWeb, shareLocalFile } from "./shareFile";
import { Platform, Alert } from "react-native";
import apiClient from "../services/apiClient";

/**
 * Sanitizes filename for Android/iOS filesystem compatibility
 */
const sanitizeFilename = (name) => {
  return name.replace(/[^\w\s.-]/gi, '').replace(/\s+/g, '_');
};

/**
 * Universal Download Utility
 * Handles Web, iOS, and Android file saving/sharing
 */
export const downloadFile = async (url, filename, mimeType = "application/pdf") => {
  if (!url) {
    throw new Error("Invalid URL provided for download");
  }

  const safeFilename = sanitizeFilename(filename);

  // Ensure URL is absolute for Native
  const baseURL = apiClient.baseURL || "https://api.lunest.app";
  const absoluteUrl = url.startsWith('http') ? url : `${baseURL}/${url.startsWith('/') ? url.substring(1) : url}`;

  console.log(`[DownloadUtils] Starting download: ${absoluteUrl} (${filename})`);

  try {
    // 1. WEB / PWA: the device share sheet with the file; a normal download where sharing isn't offered.
    if (Platform.OS === "web") {
      try {
        const result = await fetchAndShareOnWeb(absoluteUrl, safeFilename, mimeType);
        return { success: true, platform: 'web', result };
      } catch (webError) {
        if (/isn't available|Download failed/.test(String(webError?.message))) throw webError;
        // Network/CORS trouble: let the browser open the file itself
        window.open(absoluteUrl, '_blank');
        return { success: true, platform: 'web', result: 'opened' };
      }
    }

    // 2. NATIVE (iOS/Android): download (checking the HTTP status) and share.
    const shown = await downloadAndShare(absoluteUrl, safeFilename, mimeType);
    return { success: true, platform: Platform.OS, shown };

  } catch (error) {
    console.error("[DownloadUtils] Error:", error);
    const displayMessage = error?.message || "An unexpected error occurred during the download.";
    
    Alert.alert("Download Failed", displayMessage);
    throw error;
  }
};

/**
 * Save an Image/Ref to Gallery (Native Only)
 */
export const saveRefAsImage = async (uri, filename) => {
    try {
        if (Platform.OS === 'web') {
            const blob = await (await fetch(uri)).blob(); // works for data: and blob: URLs too
            await shareBlobOnWeb(blob, filename, blob.type || 'image/png');
            return;
        }

        await shareLocalFile(uri, { mimeType: 'image/png', filename, dialogTitle: 'Save Image' });
    } catch (e) {
        console.error("[DownloadUtils] Save image error:", e);
        Alert.alert("Error", "Failed to save image.");
    }
};
