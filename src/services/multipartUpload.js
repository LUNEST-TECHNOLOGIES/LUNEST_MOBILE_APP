import * as FileSystem from "expo-file-system/legacy";

// Parallel (S3 multipart) upload for large listing videos on iOS/Android.
// One PUT over a mobile link rarely uses the full bandwidth and restarts from
// zero if it drops; several parts in flight are faster, and a failed part is
// retried on its own.

export const MULTIPART_MIN_BYTES = 16 * 1024 * 1024; // smaller files: single PUT
const PART_BYTES = 6 * 1024 * 1024; // S3 minimum is 5 MB (except the last part)
const CONCURRENCY = 3;
const PART_ATTEMPTS = 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function postJson(url, token, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.message || `Request failed (${res.status})`);
  return json.data || json;
}

const etagOf = (headers = {}) => {
  const key = Object.keys(headers).find((k) => k.toLowerCase() === "etag");
  return key ? String(headers[key]) : "";
};

/** Copy bytes [start, start+length) of the file into its own temp file. */
async function writePartFile(fileUri, start, length, index) {
  const data = await FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.Base64,
    position: start,
    length,
  });
  const partUri = `${FileSystem.cacheDirectory}upload-part-${Date.now()}-${index}.bin`;
  await FileSystem.writeAsStringAsync(partUri, data, { encoding: FileSystem.EncodingType.Base64 });
  return partUri;
}

/**
 * Upload `fileUri` (size `size` bytes) via the backend's multipart endpoints.
 * @returns {Promise<string>} public URL of the uploaded video
 */
export async function multipartUploadVideo({ apiBase, token, fileUri, size, contentType, onProgress }) {
  const partCount = Math.ceil(size / PART_BYTES);
  const start = await postJson(`${apiBase}/listings/multipart-start`, token, { contentType, partCount });
  const { uploadId, s3Key, partUrls } = start;
  if (!uploadId || !Array.isArray(partUrls) || partUrls.length !== partCount) {
    throw new Error("Multipart upload could not start");
  }

  const sent = new Array(partCount).fill(0);
  const report = () => {
    if (!onProgress) return;
    const total = sent.reduce((a, b) => a + b, 0);
    onProgress(Math.min(99, Math.round((total / size) * 100)));
  };

  const uploadPart = async (index) => {
    const offset = index * PART_BYTES;
    const length = Math.min(PART_BYTES, size - offset);
    for (let attempt = 1; ; attempt++) {
      let partUri = null;
      try {
        partUri = await writePartFile(fileUri, offset, length, index);
        const task = FileSystem.createUploadTask(
          partUrls[index],
          partUri,
          {
            httpMethod: "PUT",
            uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
            sessionType: FileSystem.FileSystemSessionType?.FOREGROUND,
          },
          (p) => {
            sent[index] = Math.min(length, p?.totalBytesSent || 0);
            report();
          },
        );
        const res = await task.uploadAsync();
        const etag = etagOf(res?.headers);
        if (!res || res.status < 200 || res.status >= 300 || !etag) {
          throw new Error(`Part ${index + 1} failed (${res?.status ?? "no response"})`);
        }
        sent[index] = length;
        report();
        return { partNumber: index + 1, etag };
      } catch (error) {
        sent[index] = 0;
        if (attempt >= PART_ATTEMPTS) throw error;
        await sleep(800 * attempt);
      } finally {
        if (partUri) FileSystem.deleteAsync(partUri, { idempotent: true }).catch(() => {});
      }
    }
  };

  try {
    const parts = new Array(partCount);
    let next = 0;
    const worker = async () => {
      while (next < partCount) {
        const index = next++;
        parts[index] = await uploadPart(index);
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, partCount) }, worker));

    const done = await postJson(`${apiBase}/listings/multipart-complete`, token, { uploadId, s3Key, parts });
    if (onProgress) onProgress(100);
    return done.url || done.publicUrl;
  } catch (error) {
    postJson(`${apiBase}/listings/multipart-abort`, token, { uploadId, s3Key }).catch(() => {});
    throw error;
  }
}
