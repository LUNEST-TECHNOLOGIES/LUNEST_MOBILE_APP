// Image & video compression service (native path, as used by the listing photo/video uploads).

const mockSizes = {};
const mockSaves = [];
let mockImageSize = { width: 4032, height: 3024 };

jest.mock("expo-constants", () => ({ executionEnvironment: "storeClient" })); // Expo Go

jest.mock("expo-file-system/legacy", () => ({
  getInfoAsync: jest.fn(async (uri) => ({ exists: true, size: mockSizes[uri] ?? 0 })),
}));
jest.mock("expo-file-system/next", () => {
  throw new Error("not available in tests");
});

jest.mock("expo-image-manipulator", () => {
  const SaveFormat = { JPEG: "jpeg", PNG: "png" };
  const ImageManipulator = {
    manipulate: jest.fn((uri) => {
      const ops = [];
      const context = {
        resize: jest.fn((size) => {
          ops.push(size);
          return context;
        }),
        renderAsync: jest.fn(async () => ({
          saveAsync: jest.fn(async ({ compress }) => {
            const out = `file:///cache/out_${mockSaves.length}.jpg`;
            mockSaves.push({ uri, compress, ops: [...ops] });
            // Size shrinks with quality: 0.8 → 3MB, 0.65 → 2.4MB, 0.5 → 1.8MB, 0.4 → 1.5MB
            mockSizes[out] = Math.round(compress * 3.75 * 1024 * 1024);
            return { uri: out, width: 2048, height: 1536 };
          }),
          release: jest.fn(),
        })),
        release: jest.fn(),
      };
      return context;
    }),
  };
  return { ImageManipulator, SaveFormat };
});

jest.mock("react-native-compressor", () => {
  throw new Error("react-native-compressor must not be loaded in Expo Go");
});

const MB = 1024 * 1024;

const loadService = () => {
  const { Image, Platform } = require("react-native");
  Platform.OS = "ios";
  jest.spyOn(Image, "getSize").mockImplementation((_uri, ok) => ok(mockImageSize.width, mockImageSize.height));
  return require("../src/services/imageCompressionService");
};

beforeEach(() => {
  jest.resetModules();
  mockSaves.length = 0;
  for (const key of Object.keys(mockSizes)) delete mockSizes[key];
  mockImageSize = { width: 4032, height: 3024 };
  jest.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe("computeResize", () => {
  it("caps the longest side and keeps aspect ratio", () => {
    const { computeResize } = loadService();
    expect(computeResize(4032, 3024)).toEqual({ width: 2048 });
    expect(computeResize(3024, 4032)).toEqual({ height: 2048 });
    expect(computeResize(1200, 900)).toBeNull();
    expect(computeResize(0, 0)).toBeNull();
  });
});

describe("compressImage (native)", () => {
  it("resizes a large photo and lowers quality until it fits the target", async () => {
    const service = loadService().default;
    mockSizes["file:///photo.jpg"] = 6 * MB;

    const result = await service.compressImage("file:///photo.jpg", 2);

    expect(result.compressed).toBe(true);
    expect(result.size).toBeLessThanOrEqual(2 * MB);
    expect(result.originalSize).toBe(6 * MB);
    expect(mockSaves.map((s) => s.compress)).toEqual([0.8, 0.65, 0.5]);
    expect(mockSaves[0].ops).toEqual([{ width: 2048 }]);
  });

  it("leaves a small photo that fits the size and dimension caps untouched", async () => {
    const service = loadService().default;
    mockImageSize = { width: 1200, height: 900 };
    mockSizes["file:///small.jpg"] = 300 * 1024;

    const result = await service.compressImage("file:///small.jpg", 2);

    expect(result).toEqual({ uri: "file:///small.jpg", size: 300 * 1024, compressed: false, originalSize: 300 * 1024 });
    expect(mockSaves).toHaveLength(0);
  });

  it("keeps the original if re-encoding would make an unresized photo bigger", async () => {
    const service = loadService().default;
    mockImageSize = { width: 1600, height: 1200 };
    mockSizes["file:///mid.jpg"] = 1 * MB;

    const result = await service.compressImage("file:///mid.jpg", 2);

    expect(result.uri).toBe("file:///mid.jpg");
    expect(result.compressed).toBe(false);
  });

  it("returns the original instead of throwing when the manipulator fails", async () => {
    const service = loadService().default;
    const { ImageManipulator } = require("expo-image-manipulator");
    ImageManipulator.manipulate.mockImplementationOnce(() => {
      throw new Error("decode failed");
    });
    jest.spyOn(console, "warn").mockImplementation(() => {});
    mockSizes["file:///broken.jpg"] = 5 * MB;

    const result = await service.compressImage("file:///broken.jpg", 2);

    expect(result).toEqual({ uri: "file:///broken.jpg", size: 0, compressed: false });
  });
});

describe("compressVideo (native)", () => {
  it("skips compression in Expo Go without loading react-native-compressor", async () => {
    const service = loadService().default;
    mockSizes["file:///clip.mp4"] = 40 * MB;
    const onProgress = jest.fn();

    const result = await service.compressVideo("file:///clip.mp4", onProgress, 50);

    expect(result).toEqual({ uri: "file:///clip.mp4", size: 40 * MB, compressed: false });
    expect(onProgress).not.toHaveBeenCalled();
  });
});

describe("formatBytes", () => {
  it("formats sizes and handles empty values", () => {
    const service = loadService().default;
    expect(service.formatBytes(0)).toBe("0 Bytes");
    expect(service.formatBytes(undefined)).toBe("0 Bytes");
    expect(service.formatBytes(1536)).toBe("1.5 KB");
    expect(service.formatBytes(2 * MB)).toBe("2 MB");
  });
});

describe("compressImage (web / PWA)", () => {
  const setupWeb = ({ width = 4000, height = 3000, originalBytes = 5 * MB, decodeFails = false, bytesPerQuality = 3.75 * MB } = {}) => {
    const { Platform } = require("react-native");
    Platform.OS = "web";
    const encoded = [];
    const ctx = { fillRect: jest.fn(), drawImage: jest.fn(), fillStyle: "", imageSmoothingQuality: "" };
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ctx,
      toBlob: (cb, type, quality) => {
        encoded.push({ type, quality, width: canvas.width, height: canvas.height });
        cb({ size: Math.round(quality * bytesPerQuality), type });
      },
    };
    global.document = { createElement: jest.fn(() => canvas) };
    global.fetch = jest.fn(async () => ({ blob: async () => ({ size: originalBytes }) }));
    global.URL.createObjectURL = jest.fn(() => "blob:compressed");
    global.Image = class {
      set src(_v) {
        this.naturalWidth = width;
        this.naturalHeight = height;
        setTimeout(() => (decodeFails ? this.onerror(new Error("x")) : this.onload()), 0);
      }
    };
    const service = require("../src/services/imageCompressionService").default;
    return { service, encoded, ctx };
  };

  afterEach(() => {
    delete global.document;
    delete global.Image;
  });

  it("scales a large browser photo to 2048px and fits the size target", async () => {
    const { service, encoded, ctx } = setupWeb();
    const result = await service.compressImage("blob:original", 2);
    expect(result).toMatchObject({ uri: "blob:compressed", compressed: true, originalSize: 5 * MB });
    expect(result.size).toBeLessThanOrEqual(2 * MB);
    expect(encoded[0]).toMatchObject({ type: "image/jpeg", width: 2048, height: 1536 });
    expect(encoded.map((e) => e.quality)).toEqual([0.8, 0.65, 0.5]);
    expect(ctx.fillRect).toHaveBeenCalled(); // white background for transparent PNGs
  });

  it("keeps small web photos untouched", async () => {
    const { service, encoded } = setupWeb({ width: 1000, height: 800, originalBytes: 200 * 1024 });
    const result = await service.compressImage("blob:small", 2);
    expect(result).toEqual({ uri: "blob:small", size: 200 * 1024, compressed: false, originalSize: 200 * 1024 });
    expect(encoded).toHaveLength(0);
  });

  it("uploads the original when the browser cannot decode it (e.g. HEIC in Chrome)", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    const { service } = setupWeb({ decodeFails: true });
    const result = await service.compressImage("blob:heic", 2);
    expect(result).toMatchObject({ uri: "blob:heic", compressed: false });
  });

  it("skips video compression on web and keeps the file", async () => {
    const { service } = setupWeb({ originalBytes: 30 * MB });
    const result = await service.compressVideo("blob:video", undefined, 50);
    expect(result).toEqual({ uri: "blob:video", size: 30 * MB, compressed: false });
  });
});
