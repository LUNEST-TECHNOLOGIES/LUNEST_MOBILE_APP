import fs from "fs";
import path from "path";
import { LayoutGrid } from "lucide-react-native";
import { getAmenityIcon } from "../src/utils/amenityIcons";

describe("amenity icons", () => {
  const source = fs.readFileSync(path.join(__dirname, "../app/create-listing/amenities.jsx"), "utf8");
  const labels = [...source.matchAll(/label: ['"]([^'"]+)['"], icon:/g)].map((m) => m[1]);

  it("finds the amenity list", () => expect(labels.length).toBeGreaterThan(60));

  it.each(labels)("%s has its own icon", (label) => {
    expect(getAmenityIcon(label)).not.toBe(LayoutGrid);
  });

  it("matches ids and legacy saved values too", () => {
    expect(getAmenityIcon("dining_area")).toBe(getAmenityIcon("Dining Area"));
    expect(getAmenityIcon("custom_Walk_In_Closet")).toBe(getAmenityIcon("wardrobe"));
    expect(getAmenityIcon({ label: "Wifi" })).toBe(getAmenityIcon("wifi"));
  });
});
