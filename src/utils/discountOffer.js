export const getActiveDiscount = (offer, now = new Date()) => {
  if (!offer || offer.enabled !== true) return null;
  const percentage = Number(offer.percentage);
  const start = new Date(offer.startDate);
  const end = new Date(offer.endDate);
  if (!Number.isFinite(percentage) || percentage < 1 || percentage > 90 || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  start.setHours(0, 0, 0, 0);
  const endOfDate = new Date(end);
  endOfDate.setHours(23, 59, 59, 999);
  if (now < start || now > endOfDate) return null;
  return { percentage, startDate: start, endDate: endOfDate };
};

export const formatOfferEndDate = (offer) => {
  const end = offer?.endDate ? new Date(offer.endDate) : null;
  if (!end || Number.isNaN(end.getTime())) return "";
  return end.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
};

// Short form for the crossed-out pre-promo price, e.g. ₦1.60M, ₦850K, ₦4.50B.
export const formatStrikePrice = (amount) => {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n >= 1e9) return `₦${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `₦${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e5) return `₦${Math.round(n / 1e3)}K`;
  if (n >= 1e3) return `₦${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  return `₦${Math.round(n).toLocaleString("en-NG")}`;
};

// Font size for the promo price so the whole line (price, old price, period) fits on one row.
export const promoPriceFontSize = (text) => {
  const len = String(text || "").length;
  if (len <= 8) return 22;
  if (len <= 10) return 20;
  if (len <= 12) return 18;
  if (len <= 14) return 16;
  return 14;
};
