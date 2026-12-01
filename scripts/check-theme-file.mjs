// Checks one theme file the way the app and the sharing function do.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { ThemeError, containsBlockedWord, decodeTheme, themeSlug } from "./theme-rules.mjs";

/// Returns `{ theme }` when the file is fine, or `{ problem }` with a sentence
/// saying what to fix. The file name must be `<slug>.swiftlytheme`.
export function checkThemeFile(path) {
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
  const expected = `${themeSlug(theme.name)}.swiftlytheme`;
  if (basename(path) !== expected) {
    return { problem: `The file must be named ${expected} to match the theme's name.` };
  }
  return { theme };
}
