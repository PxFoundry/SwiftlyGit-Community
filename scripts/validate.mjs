// Checks the theme files named on the command line, for example:
//   node scripts/validate.mjs $(git diff --name-only origin/main...HEAD)
// Anything that isn't a theme file is ignored (those changes are reviewed by hand).
// Files that were deleted are skipped. Exits 1 if any theme has a problem.
import { existsSync } from "node:fs";
import { checkThemeFile } from "./check-theme-file.mjs";

const files = process.argv.slice(2).filter((path) => /^themes\/[^/]+\.swiftlytheme$/.test(path));
let failed = false;

for (const file of files) {
  if (!existsSync(file)) continue;
  const { problem } = checkThemeFile(file);
  if (problem) {
    failed = true;
    console.log(`::error file=${file}::${problem}`);
    console.error(`${file}: ${problem}`);
  } else {
    console.log(`${file}: ok`);
  }
}

if (files.length === 0) console.log("No theme files changed.");
process.exit(failed ? 1 : 0);
