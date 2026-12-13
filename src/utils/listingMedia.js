import { isLocalMediaUri, resolveImageUrlSync } from "./imageUtils";

/**
 * Listing media helpers shared by the edit flow, the photos step and review.
 * Server listings store paths like "uploads/x.jpg"; drafts hold full URLs or
 * device files (file:, content:, ph:, blob:, data:).
 */

// The API has returned media as strings and as objects. Keep the common
// storage metadata variants so a cover object still resolves to an image URL.
const rawUriOf = (item) => (typeof item === "string" ? item : item?.url || item?.uri || item?.location || item?.storagePath || item?.path || item?.src || item?.file || item?.filename || item?.fileName || item?.key || item?.name || "");

const VIDEO_PATTERN = /\.(mp4|mov|webm|avi|m4v|mkv|3gp|qt)(\?|#|$)/i;

/** True for a video file or an item already tagged as video. Photos stay photos. */
export const isVideoMedia = (item) => {
  if (!item) return false;
  if (typeof item === "object") {
    const kind = String(item.type || item.mediaType || "").toLowerCase();
    if (kind === "video") return true;
    if (kind === "image" || kind === "photo") return false;
  }
  const uri = rawUriOf(item);
  return VIDEO_PATTERN.test(uri) || /\/videos\//i.test(uri);
};

/**
 * Cover photo first, then the other photos, then videos.
 * A video stored inside the photo list cannot take the cover slot.
 */
export const orderListingMedia = (listing = {}) => {
  const photoSource =
    asArray(listing.propertyImages).length > 0 ? listing.propertyImages
      : asArray(listing.images).length > 0 ? listing.images
        : asArray(listing.photos).length > 0 ? listing.photos
          : listing.image ? [listing.image] : [];
  const images = [];
  const videos = [];
  const seen = new Set();

  const consider = (item, forceVideo = false) => {
    const uri = rawUriOf(item);
    if (!uri) return;
    const key = uri.split("?")[0];
    if (seen.has(key)) return;
    seen.add(key);
    if (forceVideo || isVideoMedia(item)) videos.push(item);
    else images.push(item);
  };

  const cover = listing.coverImage;
  if (cover && !isVideoMedia(cover)) consider(cover);
  asArray(photoSource).forEach((item) => consider(item));
  asArray(listing.propertyVideos || listing.videos || listing.video).forEach((item) => consider(item, true));

  return { images, videos, cover: images[0] || null };
};

/** Full URL for a server path; device files are returned unchanged. */
export const toMediaUrl = (item, baseURL) => {
  const raw = rawUriOf(item);
  if (!raw) return null;
  return isLocalMediaUri(raw) ? raw : resolveImageUrlSync(raw, baseURL);
};

const asArray = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return value ? [value] : [];
};

/** Photos and videos of a saved listing, ready for the editor (order kept, duplicates removed). */
export const editableListingMedia = (listing = {}, baseURL) => {
  const photoSource =
    asArray(listing.propertyImages).length > 0 ? listing.propertyImages
      : asArray(listing.images).length > 0 ? listing.images
        : listing.photos;
  const videoSource = listing.propertyVideos || listing.videos || listing.video;
  const resolve = (items) => [...new Set(asArray(items).map((item) => toMediaUrl(item, baseURL)).filter(Boolean))];
  return { photos: resolve(photoSource), videos: resolve(videoSource) };
};

/** True when the item is already on the server and must not be re-uploaded. */
export const isUploadedMedia = (uri) => typeof uri === "string" && uri.length > 0 && !isLocalMediaUri(uri);

/**
 * Swap each device file for its uploaded URL in place, so the host's order
 * (photos[0] is the cover) survives an edit. Already-uploaded items are kept.
 */
export const replaceLocalWithUploaded = (items, uploadedUrls) => {
  const queue = [...(uploadedUrls || [])];
  return (items || [])
    .filter(Boolean)
    .map((item) => (isUploadedMedia(item) ? item : queue.shift()))
    .filter(Boolean);
};

// ---- Upload-queue aliases (photos step) ----
// A task can be referred to by its picker URI, its permanent local copy, or its server URL.
export const taskUris = (task) => [task?.originalUri, task?.localUri, task?.serverUrl].filter(Boolean);
export const taskMatches = (task, uri) => !!uri && taskUris(task).includes(uri);
export const taskDisplayUri = (task) =>
  (task?.status === "completed" && task?.serverUrl) || task?.localUri || task?.originalUri;
export const uniqueList = (items) => [...new Set((items || []).filter(Boolean))];

/** Replace every alias of the task in `list` with its current URI, dedupe, append if missing, cap at `max`. */
export const mergeTaskIntoList = (list, task, max) => {
  const current = taskDisplayUri(task);
  if (!current) return list;
  let found = false;
  const next = [];
  for (const item of list) {
    if (taskMatches(task, item)) {
      if (!found) next.push(current);
      found = true;
    } else {
      next.push(item);
    }
  }
  if (!found) next.push(current);
  const deduped = uniqueList(next).slice(0, max);
  const unchanged = deduped.length === list.length && deduped.every((v, i) => v === list[i]);
  return unchanged ? list : deduped;
};

/**
 * Small web-optimised copy of a listing photo for cards (~720px WebP, made by
 * the server next to the original). Returns null when the photo has none, so
 * callers keep the original as the fallback.
 */
export const toCardThumbUrl = (uri) => {
  if (typeof uri !== "string") return null;
  const m = uri.match(/^(https:\/\/[^/]+)\/listings\/images\/([^/?#]+)\.(jpe?g|png|webp|heic|heif)(\?.*)?$/i);
  return m ? `${m[1]}/listings/thumbs/${m[2]}.webp` : null;
};
