// Builds index.json from every file in themes/. Run from the repository root:
//   node scripts/build-index.mjs
// A theme that fails its checks (a symbolic link or a folder named like a
// theme among them) is left out with a warning. index.json is
// rewritten only when the list of themes changed, so `updated` doesn't churn.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { checkThemeFile } from "./check-theme-file.mjs";
import { isDark } from "./theme-rules.mjs";

/// `{ format, updated, themes }` for the theme files in `themesFolder`,
/// sorted by name (ignoring case), then by file name.
export function buildIndex(themesFolder, now = new Date(), warn = console.warn) {
  const themes = [];
  for (const file of readdirSync(themesFolder).filter((name) => name.endsWith(".swiftlytheme"))) {
    const { theme, problem } = checkThemeFile(join(themesFolder, file));
    if (problem) {
      warn(`Skipping ${file}: ${problem}`);
      continue;
    }
    themes.push({ file, isDark: isDark(theme.background), theme });
  }
  themes.sort((a, b) =>
    a.theme.name.toLowerCase().localeCompare(b.theme.name.toLowerCase(), "en") ||
    (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return { format: 1, updated: now.toISOString(), themes };
}

/// Writes `indexPath` unless it already lists the same themes. Returns true if it wrote.
export function writeIndex(themesFolder, indexPath, now = new Date()) {
  const index = buildIndex(themesFolder, now);
  if (existsSync(indexPath)) {
    try {
      const old = JSON.parse(readFileSync(indexPath, "utf8"));
      if (JSON.stringify(old.themes) === JSON.stringify(index.themes)) return false;
    } catch {
      // An unreadable index is replaced.
    }
  }
  writeFileSync(indexPath, JSON.stringify(index, null, 2) + "\n");
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(writeIndex("themes", "index.json") ? "Wrote index.json" : "index.json is up to date");
}
