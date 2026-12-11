const fs = require("node:fs");
const path = require("node:path");

const environment = process.argv[2];
const sourceByEnvironment = {
  development: ".env.development",
  production: ".env.production",
};
const sourceName = sourceByEnvironment[environment];

if (!sourceName) {
  console.error("Usage: node scripts/switch-env.cjs <development|production>");
  process.exit(1);
}

const sourcePath = path.resolve(process.cwd(), sourceName);
const targetPath = path.resolve(process.cwd(), ".env");

if (!fs.existsSync(sourcePath)) {
  console.error(`Cannot switch to ${environment}: ${sourceName} does not exist.`);
  process.exit(1);
}

try {
  fs.copyFileSync(sourcePath, targetPath);
  console.log(`Switched environment to ${environment} (${sourceName} → .env).`);
} catch (error) {
  console.error(`Could not switch environment: ${error.message}`);
  process.exit(1);
}
