/**
 * Image Compression Service
 * Compresses images to maximum 10MB with optimized quality
 * Uses new expo-file-system File API with legacy fallback
 * Supports web platform with canvas-based compression
 */

import Constants from "expo-constants";
import { Platform, Image as RNImage, NativeModules, TurboModuleRegistry } from "react-native";

// Expo Go does not ship react-native-compressor's native module; requiring it there
// logs native-module errors. Only load it in dev/production builds where it is linked.
const isExpoGo = Constants?.executionEnvironment === "storeClient";
const loadNativeCompressor = () => {
  if (Platform.OS === "web" || isExpoGo) return null;
  const linked =
    !!NativeModules.Compressor ||
    !!NativeModules.VideoCompressor ||
    !!TurboModuleRegistry?.get?.("Compressor");
  if (!linked) return null;
  try {
    return require("react-native-compressor");
  } catch {
    return null;
  }
};

// Longest side kept for listing photos. 2048px is sharp on every phone/tablet screen.
export const MAX_IMAGE_DIMENSION = 2048;
// Quality steps tried in order until the image is under the size target.
export const IMAGE_QUALITY_STEPS = [0.8, 0.65, 0.5, 0.4];
// Photos smaller than this that also fit the dimension cap are uploaded untouched.
export const SKIP_COMPRESSION_BELOW_BYTES = 600 * 1024;

/** Resize keeping aspect ratio so the longest side is at most `maxDimension`. Returns null when no resize is needed. */
export const computeResize = (width, height, maxDimension = MAX_IMAGE_DIMENSION) => {
  if (!width || !height) return null;
  const longest = Math.max(width, height);
  if (longest <= maxDimension) return null;
  return width >= height ? { width: maxDimension } : { height: maxDimension };
};

// Only import expo-file-system on native platforms
let LegacyFileSystem = null;
let FileAPI = null;

if (Platform.OS !== "web") {
  try {
    LegacyFileSystem = require("expo-file-system/legacy");
  } catch (e) {
    console.log("📁 [ImageCompression] Legacy FileSystem not available");
  }

  try {
    const nextFS = require("expo-file-system/next");
    FileAPI = nextFS.File;
  } catch (e) {
    console.log(
      "📁 [ImageCompression] New File API not available, using legacy",
    );
  }
}

class ImageCompressionService {
  /**
   * Get file size using new File API with legacy fallback
   * @param {string} uri - File URI
   * @returns {Promise<number>} - File size in bytes
   */
  async getFileSize(uri) {
    // On web, try to get file size from blob
    if (Platform.OS === "web") {
      try {
        const response = await fetch(uri);
        const blob = await response.blob();
        return blob.size || 0;
      } catch (e) {
        console.warn(
          "⚠️ [ImageCompression] Could not get file size on web:",
          e.message,
        );
        return 0;
      }
    }

    // Try new File API first if available (native only)
    if (FileAPI) {
      try {
        const file = new FileAPI(uri);
        if (file.exists) {
          return file.size || 0;
        }
      } catch (e) {
        // Fallback to legacy API
        console.log("📁 [ImageCompression] Using legacy file info API");
      }
    }

    // Fallback to legacy API (native only)
    if (LegacyFileSystem) {
      try {
        const info = await LegacyFileSystem.getInfoAsync(uri);
        return info.size || 0;
      } catch (e) {
        console.warn(
          "⚠️ [ImageCompression] Could not get file size:",
          e.message,
        );
        return 0;
      }
    }

    return 0;
  }

  /** Load an image element on web (blob:, data:, or http URL). */
  loadWebImage(imageUri) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => resolve(img);
      // e.g. HEIC in Chrome/Firefox cannot be decoded by the browser.
      img.onerror = () => reject(new Error("Browser could not decode this image"));
      img.src = imageUri;
    });
  }

  /** Encode a canvas to a JPEG Blob (falls back to toDataURL on very old browsers). */
  encodeCanvas(canvas, quality) {
    return new Promise((resolve, reject) => {
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("Canvas encoding failed"))),
          "image/jpeg",
          quality,
        );
        return;
      }
      try {
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const binary = atob(dataUrl.split(",")[1] || "");
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        resolve(new Blob([bytes], { type: "image/jpeg" }));
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Web / PWA compression: same policy as native — cap the longest side at
   * MAX_IMAGE_DIMENSION and step JPEG quality down until it fits `maxSizeBytes`.
   * Returns a blob: URL the upload code reads with fetch().
   */
  async compressImageOnWeb(imageUri, maxSizeBytes) {
    const originalSize = await this.getFileSize(imageUri);
    const original = { uri: imageUri, size: originalSize, compressed: false, originalSize };

    let img;
    try {
      img = await this.loadWebImage(imageUri);
    } catch (decodeError) {
      console.log("ℹ️ [ImageCompression] Web decode unavailable, uploading original:", decodeError.message);
      return original;
    }

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const resize = computeResize(width, height);
    if (!resize && originalSize > 0 && originalSize <= Math.min(maxSizeBytes, SKIP_COMPRESSION_BELOW_BYTES)) {
      return original;
    }

    const scale = resize ? MAX_IMAGE_DIMENSION / Math.max(width, height) : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    ctx.fillStyle = "#FFFFFF"; // transparent PNGs would otherwise turn black as JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let best = null;
    for (const quality of IMAGE_QUALITY_STEPS) {
      const blob = await this.encodeCanvas(canvas, quality);
      best = { blob, quality };
      if (blob.size <= maxSizeBytes) break;
    }
    canvas.width = 0; // free canvas memory (important on mobile Safari PWAs)
    canvas.height = 0;

    if (!best || (!resize && originalSize > 0 && best.blob.size >= originalSize)) return original;

    console.log(
      `✅ [ImageCompression] web ${this.formatBytes(originalSize)} → ${this.formatBytes(best.blob.size)} (q=${best.quality})`,
    );
    return { uri: URL.createObjectURL(best.blob), size: best.blob.size, compressed: true, originalSize };
  }

  /**
   * Compress image file to maximum 10MB
   * Automatically compresses without user prompts
   * @param {string} imageUri - URI of the image to compress
   * @param {number} maxSizeMB - Maximum size in MB (default: 10)
   * @returns {Promise<{uri: string, size: number, compressed: boolean}>}
   */
  async compressImage(imageUri, maxSizeMB = 10) {
    try {
      const maxSizeBytes = maxSizeMB * 1024 * 1024; // Convert MB to bytes

      // Web + PWA (all browsers, incl. iOS Safari home-screen apps)
      if (Platform.OS === "web") {
        return await this.compressImageOnWeb(imageUri, maxSizeBytes);
      }

      // Native: resize to MAX_IMAGE_DIMENSION and re-encode as JPEG, lowering quality
      // until it fits the target. Uses expo-image-manipulator (works in Expo Go and builds).
      const originalSize = await this.getFileSize(imageUri);
      const dimensions = await this.getImageDimensions(imageUri);
      const resize = computeResize(dimensions.width, dimensions.height);

      if (!resize && originalSize > 0 && originalSize <= Math.min(maxSizeBytes, SKIP_COMPRESSION_BELOW_BYTES)) {
        return { uri: imageUri, size: originalSize, compressed: false, originalSize };
      }

      let manipulator = null;
      try {
        manipulator = require("expo-image-manipulator");
      } catch {
        manipulator = null;
      }
      if (!manipulator?.ImageManipulator) {
        console.log("ℹ️ [ImageCompression] expo-image-manipulator unavailable, uploading original");
        return { uri: imageUri, size: originalSize, compressed: false, originalSize };
      }

      const context = manipulator.ImageManipulator.manipulate(imageUri);
      if (resize) context.resize(resize);
      const rendered = await context.renderAsync();

      let best = null;
      try {
        for (const quality of IMAGE_QUALITY_STEPS) {
          const result = await rendered.saveAsync({
            compress: quality,
            format: manipulator.SaveFormat.JPEG,
          });
          const size = await this.getFileSize(result.uri);
          best = { uri: result.uri, size, width: result.width, height: result.height, quality };
          if (size > 0 && size <= maxSizeBytes) break;
        }
      } finally {
        rendered.release?.();
        context.release?.();
      }

      // Keep the original if re-encoding somehow made it bigger and no resize was needed.
      if (!best || (!resize && originalSize > 0 && best.size >= originalSize)) {
        return { uri: imageUri, size: originalSize, compressed: false, originalSize };
      }

      console.log(
        `✅ [ImageCompression] ${this.formatBytes(originalSize)} → ${this.formatBytes(best.size)} (q=${best.quality}, ${best.width}x${best.height})`,
      );
      return { uri: best.uri, size: best.size, compressed: true, originalSize };
    } catch (error) {
      console.warn("⚠️ [ImageCompression] Compression failed, uploading original:", error?.message || error);
      // Return original URI silently on error (don't throw)
      return {
        uri: imageUri,
        size: 0,
        compressed: false,
      };
    }
  }

  /**
   * Compress multiple images
   * @param {string[]} imageUris - Array of image URIs
   * @param {number} maxSizeMB - Maximum size per image in MB
   * @returns {Promise<Array>}
   */
  async compressImages(imageUris, maxSizeMB = 10) {
    console.log(
      "🖼️ [ImageCompression] Compressing",
      imageUris.length,
      "images...",
    );

    const compressedImages = await Promise.all(
      imageUris.map((uri) => this.compressImage(uri, maxSizeMB)),
    );

    const totalOriginal = compressedImages.reduce(
      (sum, img) => sum + (img.originalSize || img.size),
      0,
    );
    const totalCompressed = compressedImages.reduce(
      (sum, img) => sum + img.size,
      0,
    );

    console.log("📊 [ImageCompression] Batch compression complete");
    console.log("   Total original:", this.formatBytes(totalOriginal));
    console.log("   Total compressed:", this.formatBytes(totalCompressed));

    return compressedImages;
  }

  /**
   * Get image dimensions
   * @param {string} imageUri - URI of the image
   * @returns {Promise<{width: number, height: number}>}
   */
  getImageDimensions(imageUri) {
    return new Promise((resolve, reject) => {
      RNImage.getSize(
        imageUri,
        (width, height) => {
          resolve({ width, height });
        },
        (error) => {
          // Unknown size: treat as needing no resize; quality re-encode still applies.
          resolve({ width: 0, height: 0 });
        },
      );
    });
  }

  /**
   * Format bytes to human readable size
   * @param {number} bytes - Size in bytes
   * @returns {string}
   */
  formatBytes(bytes) {
    if (!bytes || bytes <= 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
  }

  /**
   * Check if image exceeds size limit
   * @param {string} imageUri - URI of the image
   * @param {number} maxSizeMB - Maximum size in MB
   * @returns {Promise<boolean>}
   */
  async exceedsLimit(imageUri, maxSizeMB = 10) {
    try {
      const size = await this.getFileSize(imageUri);
      return size > maxSizeMB * 1024 * 1024;
    } catch (error) {
      console.error("Error checking image size:", error);
      return false;
    }
  }

  /**
   * Compress video
   * @param {string} videoUri - URI of the video
   * @param {function} onProgress - Callback for progression logging
   * @param {number} maxSizeMB - Maximum size in MB (default: 50)
   * @returns {Promise<{uri: string, size: number, compressed: boolean}>}
   */
  async compressVideo(videoUri, onProgress, maxSizeMB = 50) {
    try {
      if (Platform.OS === 'web') {
        console.log("🎬 [ImageCompression] Video compression skipped on web. Using original file.");
        const size = await this.getFileSize(videoUri);
        return {
          uri: videoUri,
          size: size,
          compressed: false,
        };
      }

      console.log(`🎬 [ImageCompression] Video compression requested (Max: ${maxSizeMB}MB)`);
      
      try {
        // Only available in dev/production builds (not Expo Go).
        const compressor = loadNativeCompressor();

        if (!compressor || !compressor.Video) {
           console.log("🎬 [ImageCompression] Video compression needs a dev/production build; uploading original");
           const size = await this.getFileSize(videoUri);
           return {
             uri: videoUri,
             size: size,
             compressed: false,
           };
        }

        const { Video } = compressor;
        
        // Final sanity check before calling native methods
        if (typeof Video.compress !== 'function') {
           console.warn("🎬 [ImageCompression] Video.compress is not a function");
           throw new Error("Video.compress missing");
        }

        // Already small (e.g. iOS picker exported it at 720p): re-encoding
        // costs time and quality for little gain.
        const originalSize = await this.getFileSize(videoUri);
        if (originalSize && originalSize < 8 * 1024 * 1024) {
          return { uri: videoUri, size: originalSize, compressed: false };
        }

        // 720p at ~2.5 Mbps: sharp on a phone screen, ~19 MB per minute.
        const compressedUri = await Video.compress(
            videoUri,
            {
              compressionMethod: 'manual',
              maxSize: 1280,
              bitrate: 2_500_000,
              minimumFileSizeForCompress: 0,
            },
            (progress) => {
               if (onProgress) onProgress(progress);
               console.log(`🎬 [ImageCompression] Video compression progress: ${Math.round(progress * 100)}%`);
            }
        );

        const size = await this.getFileSize(compressedUri);
        
        // If compressed size is still over limit, we can't do much more with this library accurately without manual bitrates
        // but we've at least tried.
        
        return {
          uri: compressedUri,
          size: size,
          compressed: true,
        };
      } catch (pkgError) {
        console.warn("⚠️ [ImageCompression] react-native-compressor runtime error:", pkgError.message);
        // Fallback to original
        const size = await this.getFileSize(videoUri);
        return {
          uri: videoUri,
          size: size,
          compressed: false,
        };
      }
    } catch (error) {
      console.warn("⚠️ [ImageCompression] Video compression failed, uploading original:", error?.message || error);
      return {
        uri: videoUri,
        size: 0,
        compressed: false,
      };
    }
  }
}

export default new ImageCompressionService();
