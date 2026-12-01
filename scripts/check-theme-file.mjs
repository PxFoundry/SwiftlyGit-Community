// Checks one theme file the way the app and the sharing function do.
import { lstatSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { ThemeError, containsBlockedWord, decodeTheme, isBuiltInName, themeSlug } from "./theme-rules.mjs";

/// Returns `{ theme }` when the file is fine, or `{ problem }` with a sentence
/// saying what to fix. The path must be a regular file (not a symbolic link,
/// which could point anywhere) named `<slug>.swiftlytheme`.
export function checkThemeFile(path) {
  let stats;
  try {
    stats = lstatSync(path);
  } catch (error) {
    return { problem: `Couldn't read the file: ${error.message}` };
  }
  if (stats.isSymbolicLink()) return { problem: "A theme must be a file itself, not a symbolic link." };
  if (!stats.isFile()) return { problem: "A theme must be a regular file." };

  let theme;
  try {
    theme = decodeTheme(readFileSync(path));
  } catch (error) {
    if (error instanceof ThemeError) return { problem: error.message };
    return { problem: `Couldn't read the file: ${error.message}` };
  }
  if (containsBlockedWord(theme.name)) {
    return { problem: "The theme's name contains a word that isn't allowed. Choose another name." };
  }
  if (isBuiltInName(theme.name)) {
    return { problem: "A built-in theme already has that name. Choose another name." };
  }
  const expected = `${themeSlug(theme.name)}.swiftlytheme`;
  if (basename(path) !== expected) {
    return { problem: `The file must be named ${expected} to match the theme's name.` };
  }
  return { theme };
}
