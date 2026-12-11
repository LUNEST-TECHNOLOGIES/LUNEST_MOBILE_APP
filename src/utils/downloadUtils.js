import { downloadAndShare, shareLocalFile } from "./shareFile";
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
    // 1. WEB SUPPORT
    if (Platform.OS === "web") {
      // Direct window.open synchronously prevents Safari popup block and avoids S3 CORS errors
      window.open(absoluteUrl, '_blank');
      return { success: true, platform: 'web' };
    }

    // 2. NATIVE (iOS/Android): download (checking the HTTP status) and share.
    const shown = await downloadAndShare(absoluteUrl, safeFilename, mimeType);
    return { success: true, platform: Platform.OS, shown };

    return { success: false, error: 'Unsupported platform' };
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
            const link = document.createElement('a');
            link.href = uri;
            link.download = filename;
            link.click();
            return;
        }

        await shareLocalFile(uri, { mimeType: 'image/png', filename, dialogTitle: 'Save Image' });
    } catch (e) {
        console.error("[DownloadUtils] Save image error:", e);
        Alert.alert("Error", "Failed to save image.");
    }
};
