// Checks the theme files a pull request changes. Run it two ways:
//   BASE_REF=main node scripts/validate.mjs     (asks git what changed since origin/main)
//   node scripts/validate.mjs themes/a.swiftlytheme ...   (the files named, for local use)
// Anything outside themes/ is ignored (those changes are reviewed by hand). Anything
// inside themes/ must be a `themes/<name>.swiftlytheme` file (or themes/.gitkeep).
// Deleted files aren't listed; a file changed into a symbolic link is, and is
// turned down. Exits 1 if any change has a problem.
import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkThemeFile } from "./check-theme-file.mjs";

const themePattern = /^themes\/[^/]+\.swiftlytheme$/;

/// The paths git says were added, changed, renamed, or changed in type (a
/// file made a symbolic link) in the pull request, spelled out exactly (no
/// quoting of unusual names).
export function changedPaths(baseRef, cwd = process.cwd()) {
  const output = execFileSync(
    "git",
    ["-c", "core.quotepath=off", "diff", "-z", "--name-only", "--diff-filter=AMRT", `origin/${baseRef}...HEAD`],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, cwd },
  );
  return output.split("\0").filter(Boolean);
}

/// Splits changed paths into theme files to check and problems with paths
/// that don't belong in themes/. Paths outside themes/ are ignored.
export function sortPaths(paths) {
  const themes = [];
  const problems = [];
  for (const path of paths) {
    if (!path.startsWith("themes/")) continue;
    if (themePattern.test(path)) themes.push(path);
    else if (path !== "themes/.gitkeep") {
      problems.push({ path, problem: "Only files named <name>.swiftlytheme can go directly in themes/." });
    }
  }
  return { themes, problems };
}

/// Text safe to put in a GitHub Actions annotation: `%`, carriage returns and
/// line breaks encoded as GitHub expects, other control characters dropped.
/// A property (like the file name) also encodes `:` and `,`.
export function annotationText(text, isProperty = false) {
  let result = String(text)
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A")
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, "");
  if (isProperty) result = result.replace(/:/g, "%3A").replace(/,/g, "%2C");
  return result;
}

function report(path, problem) {
  console.log(`::error file=${annotationText(path, true)}::${annotationText(problem)}`);
  console.error(`${path}: ${problem}`);
}

function main() {
  const args = process.argv.slice(2);
  const paths = args.length ? args : changedPaths(requiredBaseRef());
  const { themes, problems } = sortPaths(paths);
  let failed = false;

  for (const { path, problem } of problems) {
    failed = true;
    report(path, problem);
  }
  for (const file of themes) {
    // Named on the command line but not there; a broken link is still checked.
    if (!isPresent(file)) continue;
    const { problem } = checkThemeFile(file);
    if (problem) {
      failed = true;
      report(file, problem);
    } else {
      console.log(`${file}: ok`);
    }
  }
  if (themes.length === 0 && problems.length === 0) console.log("No theme files changed.");
  process.exit(failed ? 1 : 0);
}

function isPresent(path) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

function requiredBaseRef() {
  const baseRef = process.env.BASE_REF;
  if (!baseRef) {
    console.error("Set BASE_REF to the branch the pull request targets, or name the files to check.");
    process.exit(1);
  }
  return baseRef;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
