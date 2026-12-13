#!/usr/bin/env node
/**
 * Didit SDK 4.5.3 reads ReactContext.currentActivity as a Kotlin synthetic
 * property. React Native 0.88 requires calling getCurrentActivity() explicitly.
 * Apply this after install so clean EAS builds receive the same Android fix.
 */
const fs = require("fs");
const path = require("path");

const target = path.join(
  __dirname,
  "..",
  "node_modules",
  "@didit-protocol",
  "sdk-react-native",
  "android",
  "src",
  "main",
  "java",
  "com",
  "sdkreactnative",
  "SdkReactNativeModule.kt",
);

if (!fs.existsSync(target)) {
  console.error("[patch-didit-rn88] Didit Android module source was not found");
  process.exit(1);
}

const original = fs.readFileSync(target, "utf8");
const fixed = original.replace(/val activity = currentActivity\b/g, "val activity = getCurrentActivity()");

if (fixed === original && !original.includes("val activity = getCurrentActivity()")) {
  console.error("[patch-didit-rn88] expected currentActivity access was not found; review the installed Didit SDK source");
  process.exit(1);
}

if (fixed !== original) fs.writeFileSync(target, fixed);
console.log("[patch-didit-rn88] React Native 0.88 Android activity access is patched");

// 2) Release builds crashed at launch ("Array contains no element matching the predicate"):
// the package picks a ReactModuleInfo constructor by reflection, and R8 strips/reshapes the
// constructors it never sees called. Call the RN 0.79+ constructor directly instead.
const pkgTarget = path.join(path.dirname(target), "SdkReactNativePackage.kt");
if (!fs.existsSync(pkgTarget)) {
  console.error("[patch-didit-rn88] Didit Android package source was not found");
  process.exit(1);
}
const pkgSrc = fs.readFileSync(pkgTarget, "utf8");
const directInfo = `override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      SdkReactNativeModule.NAME to ReactModuleInfo(
        SdkReactNativeModule.NAME,
        SdkReactNativeModule.NAME,
        false, // canOverrideExistingModule
        false, // needsEagerInit
        false, // isCxxModule
        true,  // isTurboModule
      ),
    )
  }
}
`;
if (!pkgSrc.includes("ReactModuleInfo(\n        SdkReactNativeModule.NAME")) {
  const start = pkgSrc.indexOf("override fun getReactModuleInfoProvider()");
  if (start === -1) {
    console.error("[patch-didit-rn88] getReactModuleInfoProvider not found; review the installed Didit SDK source");
    process.exit(1);
  }
  fs.writeFileSync(pkgTarget, pkgSrc.slice(0, start) + directInfo);
}
console.log("[patch-didit-rn88] Didit module info uses the direct ReactModuleInfo constructor");
