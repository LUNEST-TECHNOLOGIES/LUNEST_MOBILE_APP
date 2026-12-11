/**
 * Performance & Insights
 *
 * One chart card driven by two toggles in a single row above it:
 *   metric: Bookings | Earnings
 *   range:  7 days   | 4 years
 * Each view is one series drawn as bars (counts and money per day/year are
 * magnitudes over discrete periods). Tap a bar to read its exact value; the
 * latest period is selected by default. Drawn with react-native-svg so it looks
 * the same on iOS, Android, web and PWA.
 */

import { useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Line, Path, Rect, Text as SvgText } from "react-native-svg";

const ACCENT = "#192DFF"; // validated against the white card (dataviz validator: all checks pass)
const ACCENT_SOFT = "#C9CFFF"; // unselected bars: same hue, lighter, so the selected bar leads
const INK = "#010135";
// SVG text defaults to a serif font on web; use the system UI font everywhere so iOS, Android and web match.
const CHART_FONT = Platform.select({ web: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", default: undefined });
const MUTED = "#64748B";
const GRID = "#EEF0F4";

const METRICS = [
  { id: "bookings", label: "Bookings" },
  { id: "earnings", label: "Earnings" },
];
const RANGES = [
  { id: "week", label: "7 days" },
  { id: "year", label: "4 years" },
];

const rolling7Days = () => {
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = new Date();
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (6 - i));
    return names[d.getDay()];
  });
};

const last4Years = () => {
  const year = new Date().getFullYear();
  return Array.from({ length: 4 }, (_, i) => String(year - 3 + i));
};

const toNumbers = (values, length) => {
  const list = Array.isArray(values) && values.length > 0 ? values : Array(length).fill(0);
  return list.map((v) => Math.max(0, Number(v) || 0));
};

const formatMoney = (amount, compact = true) => {
  const n = Math.round(Number(amount) || 0);
  if (compact && n >= 1_000_000) return `₦${Number((n / 1_000_000).toFixed(1))}M`;
  if (compact && n >= 1_000) return `₦${Math.round(n / 1_000)}K`;
  return `₦${n.toLocaleString()}`;
};

const formatCount = (n) => `${Math.round(n)}`;

// A rounded-up axis maximum with 3 even steps (0, ⅓, ⅔, max) so gridlines land on tidy numbers.
const niceMax = (value) => {
  if (value <= 0) return 3;
  const rough = value / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) || rough;
  return step * 3;
};

// Bar with 4px rounded top corners and a flat base on the baseline.
const barPath = (x, y, w, h) => {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
};

const Segmented = ({ options, value, onChange, label }) => (
  <View style={styles.segmented} accessibilityRole="tablist" accessibilityLabel={label}>
    {options.map((option) => {
      const active = option.id === value;
      return (
        <Pressable
          key={option.id}
          onPress={() => onChange(option.id)}
          style={[styles.segment, active && styles.segmentActive]}
          accessibilityRole="tab"
          accessibilityState={{ selected: active }}
          hitSlop={6}
        >
          <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{option.label}</Text>
        </Pressable>
      );
    })}
  </View>
);

const PerformanceChart = ({ bookingsData, earningsData, yearlyBookings, yearlyEarnings, years, days }) => {
  const { width: windowWidth } = useWindowDimensions();
  const [metric, setMetric] = useState("bookings");
  const [range, setRange] = useState("week");
  const [selected, setSelected] = useState(null); // index of the tapped bar; null = latest
  const [chartWidth, setChartWidth] = useState(Math.min(windowWidth - 72, 680));

  const series = useMemo(() => {
    const isWeek = range === "week";
    const labels = isWeek
      ? (Array.isArray(days) && days.length === 7 ? days : rolling7Days())
      : (Array.isArray(years) && years.length === 4 ? years.map(String) : last4Years());
    const source = metric === "bookings"
      ? (isWeek ? bookingsData : yearlyBookings)
      : (isWeek ? earningsData : yearlyEarnings);
    const values = toNumbers(source, labels.length).slice(0, labels.length);
    while (values.length < labels.length) values.push(0);
    return { labels, values };
  }, [metric, range, bookingsData, earningsData, yearlyBookings, yearlyEarnings, days, years]);

  const format = metric === "earnings" ? formatMoney : formatCount;
  const total = series.values.reduce((a, b) => a + b, 0);
  const activeIndex = selected ?? series.values.length - 1;
  const activeValue = series.values[activeIndex] ?? 0;
  const hasData = total > 0;

  // Geometry
  const height = 180;
  const axisWidth = 44; // y labels on the left
  const top = 26; // room for the selected value label
  const bottom = 24; // x labels
  const plotW = Math.max(120, chartWidth - axisWidth);
  const plotH = height - top - bottom;
  const max = niceMax(Math.max(...series.values, 0));
  const slot = plotW / series.values.length;
  const barW = Math.min(range === "week" ? 26 : 44, slot * 0.56);
  const y = (v) => top + plotH - (v / max) * plotH;
  const ticks = [0, max / 3, (2 * max) / 3, max];

  const changeMetric = (id) => { setMetric(id); setSelected(null); };
  const changeRange = (id) => { setRange(id); setSelected(null); };

  const totalLabel = range === "week" ? "Last 7 days" : `${series.labels[0]}–${series.labels[series.labels.length - 1]}`;
  const unit = metric === "bookings" ? (total === 1 ? "booking" : "bookings") : "earned";

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Performance & Insights</Text>
      </View>

      {/* Filters: one row above the chart */}
      <View style={styles.filterRow}>
        <Segmented label="Metric" options={METRICS} value={metric} onChange={changeMetric} />
        <Segmented label="Time range" options={RANGES} value={range} onChange={changeRange} />
      </View>

      <View style={styles.card}>
        {/* Headline: total for the range, then the tapped period */}
        <View style={styles.summaryRow}>
          <View>
            <Text style={styles.summaryLabel}>{totalLabel}</Text>
            <Text style={styles.summaryValue}>
              {metric === "earnings" ? formatMoney(total, false) : formatCount(total)}
              {metric === "bookings" ? <Text style={styles.summaryUnit}> {unit}</Text> : null}
            </Text>
          </View>
          <View style={styles.selectedBox}>
            <Text style={styles.summaryLabel}>{series.labels[activeIndex]}</Text>
            <Text style={styles.selectedValue}>
              {metric === "earnings" ? formatMoney(activeValue, false) : `${formatCount(activeValue)} ${activeValue === 1 ? "booking" : "bookings"}`}
            </Text>
          </View>
        </View>

        <View
          style={styles.plot}
          onLayout={(e) => setChartWidth(Math.max(160, e.nativeEvent.layout.width))}
          accessibilityRole="image"
          accessibilityLabel={`${metric === "bookings" ? "Bookings" : "Earnings"}, ${totalLabel}: ${series.labels
            .map((label, i) => `${label} ${format(series.values[i])}`)
            .join(", ")}`}
        >
          <Svg width={chartWidth} height={height}>
            {/* Recessive grid + y labels (one axis only) */}
            {ticks.map((t, i) => (
              <Line key={`g${i}`} x1={axisWidth} x2={chartWidth} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            ))}
            {ticks.map((t, i) => (
              <SvgText fontFamily={CHART_FONT} key={`t${i}`} x={axisWidth - 8} y={y(t) + 4} fontSize={10} fill={MUTED} textAnchor="end">
                {format(t)}
              </SvgText>
            ))}

            {series.values.map((v, i) => {
              const cx = axisWidth + slot * i + slot / 2;
              const x = cx - barW / 2;
              const barTop = y(v);
              const isActive = i === activeIndex;
              return (
                <Path
                  key={`b${i}`}
                  d={barPath(x, barTop, barW, top + plotH - barTop)}
                  fill={isActive ? ACCENT : ACCENT_SOFT}
                />
              );
            })}

            {/* Value label only on the selected bar (never a number on every bar) */}
            {hasData && series.values[activeIndex] > 0 && (
              <SvgText fontFamily={CHART_FONT}
                x={axisWidth + slot * activeIndex + slot / 2}
                y={y(series.values[activeIndex]) - 7}
                fontSize={11}
                fontWeight="700"
                fill={INK}
                textAnchor="middle"
              >
                {format(series.values[activeIndex])}
              </SvgText>
            )}

            {series.labels.map((label, i) => (
              <SvgText fontFamily={CHART_FONT}
                key={`x${i}`}
                x={axisWidth + slot * i + slot / 2}
                y={height - 6}
                fontSize={11}
                fontWeight={i === activeIndex ? "700" : "400"}
                fill={i === activeIndex ? INK : MUTED}
                textAnchor="middle"
              >
                {label}
              </SvgText>
            ))}

            {/* Tap targets: the whole column, bigger than the bar */}
            {series.values.map((_, i) => (
              <Rect
                key={`h${i}`}
                x={axisWidth + slot * i}
                y={0}
                width={slot}
                height={height}
                fill="transparent"
                onPress={() => setSelected(i)}
              />
            ))}
          </Svg>

          {!hasData && (
            <View style={styles.emptyOverlay} pointerEvents="none">
              <Text style={styles.emptyText}>
                No {metric === "bookings" ? "bookings" : "earnings"} {range === "week" ? "in the last 7 days" : "yet"}
              </Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
    paddingHorizontal: 20,
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: INK,
    letterSpacing: -0.2,
  },
  filterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  segment: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  segmentActive: {
    backgroundColor: "#FFFFFF",
    boxShadow: "0px 1px 3px rgba(16, 24, 40, 0.12)",
  },
  segmentText: {
    fontSize: 12,
    fontWeight: "600",
    color: MUTED,
  },
  segmentTextActive: {
    color: INK,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    boxShadow: "0px 2px 10px rgba(16, 24, 40, 0.06)",
    gap: 12,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: "500",
    color: MUTED,
  },
  summaryValue: {
    fontSize: 24,
    fontWeight: "800",
    color: INK,
    marginTop: 2,
  },
  summaryUnit: {
    fontSize: 13,
    fontWeight: "600",
    color: MUTED,
  },
  selectedBox: {
    alignItems: "flex-end",
  },
  selectedValue: {
    fontSize: 14,
    fontWeight: "700",
    color: INK,
    marginTop: 2,
  },
  plot: {
    width: "100%",
  },
  emptyOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 12,
    color: MUTED,
    backgroundColor: "rgba(255,255,255,0.9)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
});

export default PerformanceChart;
