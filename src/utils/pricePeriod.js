/**
 * "year", "per year", "yearly", "annually", "Monthly", "per night" ... -> "Year", "Month", "Night".
 * One place so every card and screen shows the same price period.
 */
export const periodWord = (period) => {
  const p = String(period || "").toLowerCase();
  if (p.includes("year") || p.includes("annual")) return "Year";
  if (p.includes("month")) return "Month";
  if (p.includes("week")) return "Week";
  if (p.includes("hour")) return "Hour";
  if (p.includes("day") || p.includes("daily")) return "Day";
  return "Night";
};
