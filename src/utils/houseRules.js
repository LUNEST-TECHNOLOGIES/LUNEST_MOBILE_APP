// Single source of truth for house rules: the picker, the submit payload and every display screen.
export const HOUSE_RULES = [
  { id: "no_smoking", label: "No Smoking" },
  { id: "no_pets", label: "No Pets" },
  { id: "no_parties", label: "No Parties or Events" },
  { id: "quiet_hours", label: "Quiet Hours (10 PM - 8 AM)" },
  { id: "no_unregistered", label: "No Unregistered Guests" },
  { id: "no_shoes", label: "No Shoes Inside" },
  { id: "no_cooking", label: "No Cooking" },
  { id: "recycling", label: "Recycling Required" },
];

// Long pasted rules are kept whole (a single line can be a full paragraph).
const MAX_RULE_LENGTH = 2000;

const keyOf = (value) => String(value).toLowerCase().replace(/[^a-z0-9]/g, "");

// Older listings stored shorter labels ("No Parties", "Quiet Hours") or numeric indexes.
const ALIASES = HOUSE_RULES.reduce((map, rule, index) => {
  map[keyOf(rule.id)] = rule;
  map[keyOf(rule.label)] = rule;
  map[String(index)] = rule;
  return map;
}, {});
ALIASES[keyOf("No Parties")] = HOUSE_RULES[2];
ALIASES[keyOf("Quiet Hours")] = HOUSE_RULES[3];

const BULLET_PREFIX = /^\s*(?:[-*•·▪◦‣]+|\d+[.)]|[a-z][.)])\s+/i;

const tidyCustomRule = (text) => {
  const cleaned = String(text)
    .replace(/^custom_/, "")
    .replace(BULLET_PREFIX, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.;,]+$/, "")
    .slice(0, MAX_RULE_LENGTH);
  if (!cleaned) return "";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
};

const tokensFrom = (input) => {
  if (input === null || input === undefined || input === "" || input === 0 || input === "0") return [];
  if (Array.isArray(input)) return input.flatMap(tokensFrom);
  if (typeof input === "object") {
    return Object.entries(input)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([id]) => id);
  }
  const text = String(input).trim();
  if (!text) return [];
  if (text.startsWith("[") || text.startsWith("{")) {
    try {
      return tokensFrom(JSON.parse(text));
    } catch {
      // Not JSON; fall through to delimiter parsing.
    }
  }
  return text.split(/\r?\n|,(?![^(]*\))/).map((part) => part.trim()).filter(Boolean);
};

const resolveRule = (token) => {
  const known = ALIASES[keyOf(token)];
  if (known) return { id: known.id, label: known.label };
  const label = tidyCustomRule(token);
  return label ? { id: null, label } : null;
};

/** Merge any mix of rule ids, labels, JSON strings or objects into unique, display-ready labels. */
export const formatHouseRules = (...sources) => {
  const seen = new Set();
  const labels = [];
  sources.flatMap(tokensFrom).forEach((token) => {
    const rule = resolveRule(token);
    if (!rule) return;
    const key = keyOf(rule.label);
    if (seen.has(key)) return;
    seen.add(key);
    labels.push(rule.label);
  });
  return labels;
};

/** Map stored rules back to picker ids; unknown rules come back as custom labels. */
export const toHouseRuleSelection = (...sources) => {
  const ids = [];
  const custom = [];
  sources.flatMap(tokensFrom).forEach((token) => {
    const rule = resolveRule(token);
    if (!rule) return;
    if (rule.id) {
      if (!ids.includes(rule.id)) ids.push(rule.id);
    } else if (!custom.some((label) => keyOf(label) === keyOf(rule.label))) {
      custom.push(rule.label);
    }
  });
  return { ids, custom };
};

/** Split free-text additional rules into clean lines (one rule per line, bullets stripped). */
export const formatAdditionalRules = (text) => {
  if (!text) return [];
  return String(text)
    .split(/\r?\n|\s+[•·▪]\s+/)
    .map(tidyCustomRule)
    .filter(Boolean);
};

/** Normalise free-text rules before saving: trimmed lines, no blank lines. */
export const normalizeAdditionalRulesText = (text) => formatAdditionalRules(text).join("\n");
