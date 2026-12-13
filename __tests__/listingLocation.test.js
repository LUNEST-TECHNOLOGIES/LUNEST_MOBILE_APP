jest.mock("../src/services/configService", () => ({
  __esModule: true,
  default: { getBaseURLSync: () => "https://api.lunest.app", getCloudFrontURLSync: () => "https://cdn.lunest.app" },
}));

import * as loc from "../src/utils/listingLocation";
import { toCardThumbUrl } from "../src/utils/listingMedia";

describe("listingLocation helpers used by Create Listing", () => {
  it("exports every helper the location and review screens import", () => {
    for (const name of ["NIGERIA_STATES", "normalizeCountry", "normalizeState", "getLgas", "normalizeLga",
      "isLocationComplete", "locationPatch", "selectedPlacePatch", "fullPropertyAddress", "formatPlace"]) {
      expect(loc[name]).toBeDefined();
    }
  });

  it("normalises Abuja and AMAC", () => {
    expect(loc.normalizeState("Abuja")).toBe("FCT");
    expect(loc.normalizeLga("FCT", "AMAC")).toBe("Abuja Municipal");
  });

  it("needs address, city, state and a real LGA in Nigeria", () => {
    const base = { address: "12 Road", city: "Abuja", state: "FCT", country: "Nigeria" };
    expect(loc.isLocationComplete({ ...base, lga: "Kuje" })).toBe(true);
    expect(loc.isLocationComplete({ ...base, lga: "" })).toBe(false);
    expect(loc.isLocationComplete({ ...base, address: " ", lga: "Kuje" })).toBe(false);
    expect(loc.isLocationComplete({ address: "1 St", city: "Accra", state: "Greater Accra", country: "Ghana" })).toBe(true);
  });

  it("fills the form from a picked place", () => {
    const patch = loc.selectedPlacePatch(
      { description: "Kuje, Abuja, Nigeria" },
      { address_components: [
        { long_name: "Kuje", types: ["locality"] },
        { long_name: "Kuje", types: ["administrative_area_level_2"] },
        { long_name: "Federal Capital Territory", types: ["administrative_area_level_1"] },
        { long_name: "Nigeria", types: ["country"] },
      ], geometry: { location: { lat: 8.88, lng: 7.22 } } },
      {},
    );
    expect(patch).toMatchObject({ city: "Kuje", state: "FCT", lga: "Kuje", country: "Nigeria", latitude: 8.88, longitude: 7.22 });
  });

  it("joins address lines and place names", () => {
    expect(loc.fullPropertyAddress("12 Road", " Flat 3 ")).toBe("12 Road, Flat 3");
    expect(loc.formatPlace({ lga: "Kuje", city: "Abuja", state: "FCT" })).toBe("Kuje, Abuja, FCT");
  });
});

describe("card thumbnails", () => {
  it("maps a listing photo to its small copy and leaves others alone", () => {
    expect(toCardThumbUrl("https://cdn.example/listings/images/abc-1.jpg")).toBe("https://cdn.example/listings/images/abc-1.jpg".replace("images/abc-1.jpg", "thumbs/abc-1.webp"));
    expect(toCardThumbUrl("https://cdn.example/avatars/a.jpg")).toBeNull();
    expect(toCardThumbUrl("file:///local/photo.jpg")).toBeNull();
    expect(toCardThumbUrl(null)).toBeNull();
  });
});
