#!/usr/bin/env node
/**
 * NativeWind (react-native-css-interop) tells Metro that its virtual CSS file changed
 * using the old `{ eventsQueue }` event. The Metro bundled with Expo SDK 58 expects
 * `{ changes: { addedFiles, modifiedFiles, removedFiles }, rootDir }` and crashes with
 * "Cannot read properties of undefined (reading 'addedFiles')" whenever styles rebuild.
 * This adds the new shape (keeping the old one). Safe to run repeatedly.
 */
const fs = require("fs");
const path = require("path");

const target = path.join(__dirname, "..", "node_modules", "react-native-css-interop", "dist", "metro", "index.js");
const MARKER = "/* lunest-metro-change-shape */";

if (!fs.existsSync(target)) {
  console.log("[patch-css-interop-metro] react-native-css-interop not installed, skipping");
  process.exit(0);
}
let source = fs.readFileSync(target, "utf8");
if (source.includes(MARKER)) {
  console.log("[patch-css-interop-metro] already patched");
  process.exit(0);
}

const needle = 'haste.emit("change", {\n                eventsQueue: [';
if (!source.includes(needle)) {
  console.warn("[patch-css-interop-metro] expected code not found; css-interop may have changed. Not patched.");
  process.exit(0);
}

source = source.replace(
  needle,
  `haste.emit("change", ${MARKER} {
                rootDir: require("path").parse(filePath).root,
                changes: {
                    addedFiles: [],
                    modifiedFiles: [[require("path").relative(require("path").parse(filePath).root, filePath), { modifiedTime: Date.now(), size: 1, type: "virtual", isSymlink: false }]],
                    removedFiles: [],
                },
                eventsQueue: [`,
);
fs.writeFileSync(target, source);
console.log("[patch-css-interop-metro] patched", path.relative(process.cwd(), target));
