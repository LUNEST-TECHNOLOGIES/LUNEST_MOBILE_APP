/**
 * Join a listing's place names in the given order, skipping blanks and repeats.
 *   formatPlace(listing, ["lga", "city"])          -> "Kuje, Abuja"
 *   formatPlace(listing, ["lga", "city", "state"]) -> "Kuje, Abuja, FCT"
 * Reads top-level fields first, then propertyLocation. Returns "" when none are set.
 */
const FIELD_ALIASES = {
  lga: ["lga", "localGovernment"],
  city: ["city"],
  state: ["state"],
  country: ["country"],
};

export const formatPlace = (listing = {}, fields = ["lga", "city", "state"]) => {
  const parts = [];
  for (const field of fields) {
    const keys = FIELD_ALIASES[field] || [field];
    let value = "";
    for (const key of keys) {
      value = String(listing?.[key] || listing?.propertyLocation?.[key] || "").trim();
      if (value) break;
    }
    if (value && !parts.some((part) => part.toLowerCase() === value.toLowerCase())) parts.push(value);
  }
  return parts.join(", ");
};
