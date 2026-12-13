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
