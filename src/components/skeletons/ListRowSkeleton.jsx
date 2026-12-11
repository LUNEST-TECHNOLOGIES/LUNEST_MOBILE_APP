import React from "react";
import { StyleSheet, View } from "react-native";
import SkeletonPlaceholder from "./SkeletonPlaceholder";

/**
 * Skeleton for list screens (conversations, notifications): avatar + two text lines.
 * Matches real row height so content doesn't jump when data arrives.
 */
const ListRowSkeleton = ({ rows = 7, avatarShape = "circle" }) => (
  <View style={styles.list} accessibilityLabel="Loading" accessibilityRole="progressbar">
    {Array.from({ length: rows }).map((_, index) => (
      <View key={index} style={styles.row}>
        <SkeletonPlaceholder>
          <View style={[styles.avatar, avatarShape === "square" && styles.squareAvatar]} />
        </SkeletonPlaceholder>
        <View style={styles.lines}>
          <SkeletonPlaceholder>
            <View style={[styles.line, { width: index % 2 ? "55%" : "70%" }]} />
          </SkeletonPlaceholder>
          <SkeletonPlaceholder>
            <View style={[styles.line, styles.subLine, { width: index % 3 ? "85%" : "60%" }]} />
          </SkeletonPlaceholder>
        </View>
        <SkeletonPlaceholder>
          <View style={styles.meta} />
        </SkeletonPlaceholder>
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  list: { paddingHorizontal: 20, paddingTop: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#E2E8F0" },
  squareAvatar: { borderRadius: 12 },
  lines: { flex: 1, gap: 8 },
  line: { height: 12, borderRadius: 6, backgroundColor: "#E2E8F0" },
  subLine: { height: 10 },
  meta: { width: 36, height: 10, borderRadius: 5, backgroundColor: "#E2E8F0" },
});

export default ListRowSkeleton;
