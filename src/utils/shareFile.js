import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { InteractionManager, Platform } from "react-native";

// One safe path for every "download / share a file" action on iOS, Android and web.
//
// Fixes the errors seen across the app:
// - iOS rejects a second share sheet while one is open ("Another share request
//   is being processed") → single-flight lock.
// - iOS can't present the share sheet while a bottom-sheet Modal is still
//   dismissing → wait for interactions + a short delay first.
// - Wrong UTI (".pdf") → map the mime type to the proper UTI.
// - Shared files had random names (printToFile uuids) → copy to a friendly name.

const UTI_BY_MIME = {
  "application/pdf": "com.adobe.pdf",
  "image/png": "public.png",
  "image/jpeg": "public.jpeg",
  "text/csv": "public.comma-separated-values-text",
};

let shareInFlight = null;

export const safeFilename = (name = "file") =>
  String(name)
    .replace(/[^\w.-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "") || "file";

const waitForUi = () =>
  new Promise((resolve) => {
    InteractionManager.runAfterInteractions(() => setTimeout(resolve, Platform.OS === "ios" ? 350 : 50));
  });

const withScheme = (uri) => (uri && !/^[a-z]+:\/\//i.test(uri) ? `file://${uri}` : uri);

/** Copy a local file to cache/<filename> so the share sheet shows a proper name. */
const toNamedFile = async (uri, filename) => {
  if (!filename) return uri;
  const target = `${FileSystem.cacheDirectory}${safeFilename(filename)}`;
  if (target === uri) return uri;
  try {
    await FileSystem.deleteAsync(target, { idempotent: true });
    await FileSystem.copyAsync({ from: uri, to: target });
    return target;
  } catch {
    return uri; // sharing the original file is still fine
  }
};

/** Share a local file (native). Resolves true when the sheet was shown. */
export const shareLocalFile = async (uri, { mimeType = "application/pdf", filename, dialogTitle } = {}) => {
  if (Platform.OS === "web") throw new Error("shareLocalFile is native only");
  if (shareInFlight) return shareInFlight; // a sheet is already open: don't open a second one

  shareInFlight = (async () => {
    try {
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error("Sharing isn't available on this device.");
      }
      const fileUri = await toNamedFile(withScheme(uri), filename);
      await waitForUi();
      await Sharing.shareAsync(fileUri, {
        mimeType,
        UTI: UTI_BY_MIME[mimeType] || "public.data",
        dialogTitle: dialogTitle || (filename ? `Share ${filename}` : "Share"),
      });
      return true;
    } catch (error) {
      // Dismissing the sheet is not an error.
      if (/cancel|dismiss/i.test(String(error?.message))) return false;
      throw error;
    } finally {
      shareInFlight = null;
    }
  })();
  return shareInFlight;
};

/** Download a remote file to cache and open the share sheet (native). */
export const downloadAndShare = async (url, filename, mimeType = "application/pdf", headers) => {
  const target = `${FileSystem.cacheDirectory}${safeFilename(filename)}`;
  await FileSystem.deleteAsync(target, { idempotent: true });
  const result = await FileSystem.downloadAsync(url, target, headers ? { headers } : undefined);
  if (!result || result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(target, { idempotent: true });
    throw new Error(
      result?.status === 404
        ? "This document isn't available yet. Please try again shortly."
        : `Download failed (error ${result?.status ?? "unknown"}). Please try again.`
    );
  }
  return shareLocalFile(result.uri, { mimeType, filename });
};

/** Save a blob on web through a temporary download link. */
const saveBlobOnWeb = (blob, filename) => {
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = safeFilename(filename);
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
};

/**
 * Web/PWA: open the device's own share sheet with the file (Save to Files,
 * AirDrop, WhatsApp, Mail...). Falls back to a normal download where the
 * browser can't share files, or refuses because the tap was too long ago.
 * Resolves "shared", "cancelled" or "downloaded".
 */
export const shareBlobOnWeb = async (blob, filename, mimeType = blob?.type || "application/pdf") => {
  const name = safeFilename(filename);
  try {
    const file = new File([blob], name, { type: mimeType });
    if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return "shared";
    }
  } catch (error) {
    if (error?.name === "AbortError") return "cancelled";
    // NotAllowedError and friends: fall through to a plain download
  }
  saveBlobOnWeb(blob, name);
  return "downloaded";
};

/** Web/PWA: fetch a file and hand it to the share sheet (or download it). */
export const fetchAndShareOnWeb = async (url, filename, mimeType = "application/pdf", headers) => {
  const response = await fetch(url, headers ? { headers } : undefined);
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? "This document isn't available yet. Please try again shortly."
        : `Download failed (error ${response.status}). Please try again.`
    );
  }
  return shareBlobOnWeb(await response.blob(), filename, mimeType);
};

/** Print HTML in a hidden iframe on web, so the browser can save it as a PDF. */
export const printHtmlOnWeb = (html, title = "LUNEST") =>
  new Promise((resolve, reject) => {
    try {
      const iframe = document.createElement("iframe");
      Object.assign(iframe.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
      document.body.appendChild(iframe);
      const doc = iframe.contentWindow.document;
      doc.open();
      doc.write(html.replace(/<title>[^<]*<\/title>/i, "").replace(/<head>/i, `<head><title>${title}</title>`));
      doc.close();
      const go = () => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
          resolve(true);
        } catch (e) {
          reject(e);
        } finally {
          setTimeout(() => iframe.remove(), 1000);
        }
      };
      // Give images (logo) a moment to load before printing.
      setTimeout(go, 400);
    } catch (e) {
      reject(e);
    }
  });

/**
 * Turn HTML into a PDF and share it (native), or open the print dialog with
 * "Save as PDF" (web).
 */
export const sharePdfFromHtml = async (html, filename) => {
  if (Platform.OS === "web") return printHtmlOnWeb(html, filename?.replace(/\.pdf$/i, ""));
  const Print = require("expo-print");
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  return shareLocalFile(uri, { mimeType: "application/pdf", filename });
};
