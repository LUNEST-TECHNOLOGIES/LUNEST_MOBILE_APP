// Editing a published listing must keep every existing photo/video, in order,
// through: edit start → photos step uploads → review submit.

jest.mock("../src/services/configService", () => ({
  __esModule: true,
  default: {
    getBaseURLSync: () => "https://api.lunest.app",
    getCloudFrontURLSync: () => "https://cdn.lunest.app",
  },
}));

const {
  editableListingMedia,
  isUploadedMedia,
  replaceLocalWithUploaded,
  mergeTaskIntoList,
  taskMatches,
  orderListingMedia,
} = require("../src/utils/listingMedia");

const BASE = "https://api.lunest.app";

// Shape of a listing as returned by the API (server stores relative paths).
const kujeListing = {
  _id: "6745f0c2a1b2c3d4e5f60718",
  propertyName: "One Bedroom Flat in Kuje",
  propertyImages: [
    "uploads/listings/kuje-living.jpg",
    { url: "uploads/listings/kuje-bedroom.jpg" },
    "/uploads/listings/kuje-kitchen.jpg",
    "https://cdn.lunest.app/listings/kuje-bath.jpg",
    "uploads/listings/kuje-living.jpg", // duplicate from the server
  ],
  propertyVideos: ["uploads/listings/kuje-tour.mp4"],
};

describe("editing a listing that has images", () => {
  it("loads every saved photo and video as a full URL, in order, without duplicates", () => {
    const { photos, videos } = editableListingMedia(kujeListing, BASE);

    expect(photos).toHaveLength(4);
    photos.forEach((uri) => expect(uri).toMatch(/^https:\/\//));
    expect(photos[0]).toContain("kuje-living.jpg"); // cover stays first
    expect(photos[3]).toBe("https://cdn.lunest.app/listings/kuje-bath.jpg");
    expect(videos).toHaveLength(1);
    expect(videos[0]).toMatch(/^https:\/\/.*kuje-tour\.mp4$/);
  });

  it("treats saved server images as already uploaded (not re-uploaded or dropped)", () => {
    expect(isUploadedMedia("uploads/listings/kuje-living.jpg")).toBe(true);
    expect(isUploadedMedia("https://cdn.lunest.app/listings/kuje-bath.jpg")).toBe(true);
    expect(isUploadedMedia("file:///var/mobile/photo.jpg")).toBe(false);
    expect(isUploadedMedia("content://media/external/images/1")).toBe(false);
    expect(isUploadedMedia("blob:https://app.lunest.app/123")).toBe(false);
    expect(isUploadedMedia("data:image/jpeg;base64,AAA")).toBe(false);
  });

  it("keeps all existing photos when the host adds a new one and submits", () => {
    const { photos } = editableListingMedia(kujeListing, BASE);
    const edited = [photos[0], "file:///cache/new-balcony.jpg", ...photos.slice(1)];

    const submitted = replaceLocalWithUploaded(edited, ["https://cdn.lunest.app/listings/new-balcony.jpg"]);

    expect(submitted).toEqual([
      photos[0],
      "https://cdn.lunest.app/listings/new-balcony.jpg",
      ...photos.slice(1),
    ]);
  });

  it("keeps existing photos when nothing new was added (edit text only)", () => {
    const { photos } = editableListingMedia(kujeListing, BASE);
    expect(replaceLocalWithUploaded(photos, [])).toEqual(photos);
  });

  it("handles listings whose images come back as a JSON string or under `images`", () => {
    const fromString = editableListingMedia({ propertyImages: JSON.stringify(["uploads/a.jpg", "uploads/b.jpg"]) }, BASE);
    expect(fromString.photos).toHaveLength(2);
    const fromImages = editableListingMedia({ images: ["uploads/c.jpg"] }, BASE);
    expect(fromImages.photos).toHaveLength(1);
    expect(editableListingMedia({}, BASE)).toEqual({ photos: [], videos: [] });
  });
});

describe("photos step upload queue (no duplicates)", () => {
  const picked = "file:///tmp/ImagePicker/IMG_001.jpg";
  const permanent = "file:///docs/listing_photos/listing_photo_1.jpg";
  const server = "https://cdn.lunest.app/listings/IMG_001.jpg";

  it("one picked photo stays one tile as it moves picker → permanent copy → uploaded", () => {
    let list = ["https://cdn.lunest.app/listings/existing.jpg", picked];
    const task = { originalUri: picked, localUri: picked, serverUrl: null, status: "uploading" };

    list = mergeTaskIntoList(list, task, 15);
    expect(list).toEqual(["https://cdn.lunest.app/listings/existing.jpg", picked]);

    task.localUri = permanent; // service copied it to permanent storage
    list = mergeTaskIntoList(list, task, 15);
    expect(list).toEqual(["https://cdn.lunest.app/listings/existing.jpg", permanent]);

    task.serverUrl = server;
    task.status = "completed";
    list = mergeTaskIntoList(list, task, 15);
    expect(list).toEqual(["https://cdn.lunest.app/listings/existing.jpg", server]);
  });

  it("collapses existing duplicates (picker + permanent) into one entry", () => {
    const task = { originalUri: picked, localUri: permanent, serverUrl: null, status: "uploading" };
    expect(mergeTaskIntoList([picked, permanent], task, 15)).toEqual([permanent]);
    expect(taskMatches(task, picked)).toBe(true);
    expect(taskMatches(task, permanent)).toBe(true);
  });

  it("never exceeds the 15-photo limit", () => {
    const full = Array.from({ length: 15 }, (_, i) => `https://cdn.lunest.app/listings/p${i}.jpg`);
    const task = { originalUri: "file:///x.jpg", localUri: "file:///x.jpg", status: "queued" };
    expect(mergeTaskIntoList(full, task, 15)).toHaveLength(15);
  });

  it("one picked video stays one video", () => {
    const vPicked = "file:///tmp/ImagePicker/VID.mov";
    const vPermanent = "file:///docs/listing_videos/v.mp4";
    const task = { originalUri: vPicked, localUri: vPermanent, serverUrl: null, status: "uploading" };
    expect(mergeTaskIntoList([vPicked], task, 3)).toEqual([vPermanent]);
  });
});

describe("cover photo comes before video", () => {
  it("keeps the cover first when a video is stored ahead of the photos", () => {
    const ordered = orderListingMedia({
      propertyImages: [
        "uploads/listings/tour.mp4",
        "uploads/listings/cover.jpg",
        "uploads/listings/kitchen.jpg",
      ],
      propertyVideos: ["uploads/listings/tour.mp4"],
    });

    expect(ordered.cover).toBe("uploads/listings/cover.jpg");
    expect(ordered.images).toEqual([
      "uploads/listings/cover.jpg",
      "uploads/listings/kitchen.jpg",
    ]);
    expect(ordered.videos).toEqual(["uploads/listings/tour.mp4"]);
  });

  it("uses coverImage when the photo list is empty", () => {
    const ordered = orderListingMedia({
      coverImage: "uploads/listings/cover.jpg",
      propertyVideos: [{ url: "uploads/listings/tour.mp4", type: "video" }],
    });
    expect(ordered.cover).toBe("uploads/listings/cover.jpg");
    expect(ordered.videos).toEqual([{ url: "uploads/listings/tour.mp4", type: "video" }]);
  });
});
