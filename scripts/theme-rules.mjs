// The rules a shared SwiftlyGit theme must follow, copied from the app's
// EditorTheme.swift and ThemeNameCheck.swift. The community repository's
// checks use this same file (as scripts/theme-rules.mjs), with the same
// blocked-words.txt and builtin-themes.txt beside it, so change the app, this
// file, and that copy together.
import { readFileSync } from "node:fs";

export const currentFormat = 1;
export const maximumFileSize = 32 * 1024;
export const maximumScopes = 200;
export const maximumNameLength = 40;

/// Why a theme file can't be used, in the app's words. `code` names the rule
/// (the app's EditorThemeError case), `value` is what broke it, if anything.
export class ThemeError extends Error {
  constructor(code, value) {
    super(themeErrorMessage(code, value));
    this.name = "ThemeError";
    this.code = code;
    this.value = value;
  }
}

function themeErrorMessage(code, value) {
  switch (code) {
    case "tooLarge": return "This theme file is too large. Theme files can be up to 32 KB.";
    case "newerFormat": return "This theme was made by a newer version of SwiftlyGit. Update SwiftlyGit to use it.";
    case "badName": return "A theme's name must be 1 to 40 characters, with no control characters.";
    case "badColor": return `\u201C${value}\u201D isn't a color. Colors look like #RRGGBB.`;
    case "badScope": return `\u201C${value}\u201D isn't a kind of code a theme can color.`;
    case "tooManyScopes": return "A theme can color at most 200 kinds of code.";
    case "blockedName": return "Choose a name without that word.";
    case "builtInName": return "A built-in theme already has that name.";
    default: return "This file isn't a SwiftlyGit theme.";
  }
}

// MARK: Reading and checking

/// Reads a theme file (a string or bytes): size, then JSON and `format`, then
/// the fields' kinds, then every rule in `validateTheme`. Returns the theme
/// with its name trimmed, its colors uppercase, and unknown or unset fields
/// left out; throws a ThemeError.
export function decodeTheme(file) {
  const bytes = typeof file === "string" ? Buffer.from(file, "utf8") : file;
  if (bytes.length > maximumFileSize) throw new ThemeError("tooLarge");

  let object;
  try {
    object = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new ThemeError("notATheme");
  }
  if (!isPlainObject(object) || !Number.isInteger(object.format) || object.format < 1) {
    throw new ThemeError("notATheme");
  }
  if (object.format > currentFormat) throw new ThemeError("newerFormat", object.format);

  const theme = readFields(object);
  validateTheme(theme);

  theme.name = trimSpaces(theme.name);
  theme.background = theme.background.toUpperCase();
  theme.foreground = theme.foreground.toUpperCase();
  for (const style of Object.values(theme.scopes)) {
    if (style.color !== undefined) style.color = style.color.toUpperCase();
  }
  return theme;
}

/// The fields the app's decoder reads, each of the kind it expects, or
/// `notATheme`. Optional fields that are null or missing are left out.
function readFields(object) {
  const fail = () => { throw new ThemeError("notATheme"); };
  const theme = { format: object.format };

  if (typeof object.id !== "string" || !uuidPattern.test(object.id)) fail();
  theme.id = object.id.toUpperCase();
  for (const key of ["name", "background", "foreground"]) {
    if (typeof object[key] !== "string") fail();
    theme[key] = object[key];
  }
  for (const key of ["author", "basedOn"]) {
    if (object[key] === undefined || object[key] === null) continue;
    if (typeof object[key] !== "string") fail();
    theme[key] = object[key];
  }

  if (!isPlainObject(object.scopes)) fail();
  theme.scopes = {};
  for (const [key, value] of Object.entries(object.scopes)) {
    if (!isPlainObject(value)) fail();
    const style = {};
    for (const [field, kind] of [["color", "string"], ["bold", "boolean"], ["italic", "boolean"]]) {
      if (value[field] === undefined || value[field] === null) continue;
      if (typeof value[field] !== kind) fail();
      style[field] = value[field];
    }
    theme.scopes[key] = style;
  }
  return theme;
}

/// Checks every rule a theme must follow, in the app's order: format, name,
/// background and foreground, number of scopes, then each scope key and
/// color in key order. Throws the first ThemeError found.
export function validateTheme(theme) {
  if (!(theme.format >= 1)) throw new ThemeError("notATheme");
  if (theme.format > currentFormat) throw new ThemeError("newerFormat", theme.format);

  const name = trimSpaces(theme.name);
  const length = graphemeCount(name);
  if (length === 0 || length > maximumNameLength || hasHiddenCharacter(name)) {
    throw new ThemeError("badName");
  }
  if (!isHexColor(theme.background)) throw new ThemeError("badColor", theme.background);
  if (!isHexColor(theme.foreground)) throw new ThemeError("badColor", theme.foreground);

  const keys = Object.keys(theme.scopes);
  if (keys.length > maximumScopes) throw new ThemeError("tooManyScopes");
  for (const key of keys.sort()) {
    if (!isScopeKey(key)) throw new ThemeError("badScope", key);
    const color = theme.scopes[key]?.color;
    if (color !== undefined && color !== null && !isHexColor(color)) throw new ThemeError("badColor", color);
  }
}

/// True when the name has a character that hides or changes how it reads:
/// a control or format character, a line or paragraph separator, a private
/// use or unassigned code point, or a Hangul filler (which draws as blank).
function hasHiddenCharacter(name) {
  return /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}\u115F\u1160\u3164\uFFA0]/u.test(name);
}

/// `#` and exactly six hex digits, either case.
export function isHexColor(value) {
  return typeof value === "string" && /^#[0-9A-Fa-f]{6}$/.test(value);
}

/// Parts joined by single dots, each starting with a lowercase letter or
/// underscore and then using lowercase letters, underscores, and hyphens.
export function isScopeKey(value) {
  return typeof value === "string" && /^[a-z_][a-z_-]*(\.[a-z_][a-z_-]*)*$/.test(value);
}

/// True when the background's luminance, `0.299r + 0.587g + 0.114b` with
/// channels from 0 to 1, is below 0.5.
export function isDark(background) {
  if (!isHexColor(background)) return false;
  const value = parseInt(background.slice(1), 16);
  const [r, g, b] = [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff].map((c) => c / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b < 0.5;
}

/// The name as lowercase ASCII letters and digits with single dashes between
/// words (accents dropped first), or "theme" if nothing is left.
export function themeSlug(name) {
  const words = foldAccents(name).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return words.length ? words.join("-") : "theme";
}

/// The file's text: indented, keys in order, unset fields left out, and a
/// final line break.
export function encodeTheme(theme) {
  return JSON.stringify(sortedKeys(theme), null, 2) + "\n";
}

function sortedKeys(value) {
  if (!isPlainObject(value)) return value;
  const result = {};
  for (const key of Object.keys(value).sort()) {
    if (value[key] !== undefined && value[key] !== null) result[key] = sortedKeys(value[key]);
  }
  return result;
}

// MARK: The name check

/// Lowercase, accents dropped, look-alike digits and symbols turned into
/// letters, then split into words of letters only.
export function foldedTokens(name) {
  const lookAlikes = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s" };
  const tokens = [];
  let current = "";
  for (const character of graphemes(foldCase(foldAccents(name)))) {
    const mapped = lookAlikes[character] ?? character;
    if (/^[a-z]$/.test(mapped)) {
      current += mapped;
    } else if (current) {
      tokens.push(current);
      current = "";
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

/// A name is blocked when one of its words is a blocked word, when a list
/// phrase's words appear one after another in it ("ball gag" in "Big Ball
/// Gag"), or when the whole name with the separators removed is a list entry
/// (so "b a d w o r d" is caught). A blocked word inside a longer, ordinary
/// word is fine.
export function containsBlockedWord(name, words = blockedWords) {
  const tokens = foldedTokens(name);
  if (tokens.some((token) => words.has(token)) || words.has(tokens.join(""))) return true;
  for (let start = 0; start < tokens.length; start++) {
    for (let end = start + 2; end <= tokens.length; end++) {
      if (words.has(tokens.slice(start, end).join(" "))) return true;
    }
  }
  return false;
}

/// True when the name, ignoring case, accents, and extra spaces, is a
/// built-in theme's name as the app shows it.
export function isBuiltInName(name, builtIns = builtInThemeNames) {
  const wanted = comparableName(name);
  return builtIns.some((file) => comparableName(displayName(file)) === wanted);
}

/// A built-in theme's name as the app shows it: its file name split at `-`
/// and `_`, each word starting with a capital ("atom-one-dark" is "Atom One
/// Dark").
export function displayName(file) {
  return file.split(/[-_]/).filter(Boolean)
    .map((word) => { const [first = "", ...rest] = graphemes(word); return first.toUpperCase() + rest.join(""); })
    .join(" ");
}

function comparableName(name) {
  return foldCase(foldAccents(trimSpaces(name).replace(/[\p{Zs}\t\n\v\f\r\u0085\u2028\u2029]+/gu, " ")));
}

/// Which name rule the name breaks, in the app's order (`blockedName`, then
/// `builtInName`), or null when it's fine to share.
export function nameErrorCode(name) {
  if (containsBlockedWord(name)) return "blockedName";
  if (isBuiltInName(name)) return "builtInName";
  return null;
}

/// null when the name is fine to share, otherwise a sentence to show.
export function nameProblem(name) {
  const code = nameErrorCode(name);
  return code ? themeErrorMessage(code) : null;
}

/// A word list, one entry per line, with `#` comments. Each entry is kept
/// with its spaces removed; a phrase is also kept as its words joined by
/// single spaces, to find those words one after another in a name.
export function parseBlockedWords(text) {
  const words = new Set();
  for (const line of listLines(text)) {
    const tokens = foldedTokens(line);
    if (tokens.length === 0) continue;
    words.add(tokens.join(""));
    if (tokens.length > 1) words.add(tokens.join(" "));
  }
  return words;
}

/// The built-in themes' file names, one per line, with `#` comments.
export function parseBuiltInThemes(text) {
  return listLines(text);
}

/// A list file's lines, trimmed, without blank lines or `#` comments.
function listLines(text) {
  const lines = [];
  for (const line of text.split(/\r\n|[\n\v\f\r\u0085\u2028\u2029]/)) {
    const trimmed = line.replace(/^[\t\p{Zs}]+|[\t\p{Zs}]+$/gu, "");
    if (trimmed && !trimmed.startsWith("#")) lines.push(trimmed);
  }
  return lines;
}

// MARK: Text helpers matching Foundation's

const uuidPattern = /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/;

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/// Trims what Foundation's `.whitespacesAndNewlines` trims: space separators,
/// tab, U+000A to U+000D, U+0085, U+2028, and U+2029 (but not U+FEFF, which
/// JavaScript's `trim()` would also remove).
function trimSpaces(text) {
  return text.replace(/^[\p{Zs}\t\n\v\f\r\u0085\u2028\u2029]+|[\p{Zs}\t\n\v\f\r\u0085\u2028\u2029]+$/gu, "");
}

/// Lowercase, with the letters Foundation's case-insensitive folding expands
/// spelled out (so "\u00DF" reads as "ss" and "\uFB01" as "fi"), as the app's
/// name check folds them.
function foldCase(text) {
  return text.toLowerCase().replace(/[\u00DF\u0149\u017F\u1E9A\uFB00-\uFB06]/g, (c) => caseFoldings[c]);
}

const caseFoldings = {
  "\u00DF": "ss", "\u0149": "\u02BCn", "\u017F": "s", "\u1E9A": "a\u02BE", "\uFB00": "ff", "\uFB01": "fi", "\uFB02": "fl",
  "\uFB03": "ffi", "\uFB04": "ffl", "\uFB05": "st", "\uFB06": "st",
};

/// Accents dropped, as Foundation's diacritic-insensitive folding does: it
/// removes nonspacing and enclosing marks and everything else that extends a
/// character (emoji skin tones, halfwidth voiced sound marks, the zero-width
/// non-joiner, a few spacing vowel signs), but keeps other spacing marks (as
/// in Devanagari). Checked against Foundation for every code point up to
/// U+2FFFF; only characters newer than this Node's Unicode differ, and a name
/// with one of those is turned down as unassigned before it gets here.
function foldAccents(text) {
  return text.normalize("NFD").replace(/[\p{Mn}\p{Me}\p{Grapheme_Extend}\u{1F3FB}-\u{1F3FF}]/gu, "").normalize("NFC");
}

const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("en", { granularity: "grapheme" }) : null;

/// The characters a person sees, as Swift's `Character` counts them.
function graphemes(text) {
  return segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
}

function graphemeCount(text) {
  return graphemes(text).length;
}

/// The list beside this file, the same one the app bundles.
export const blockedWords = parseBlockedWords(
  readFileSync(new URL("./blocked-words.txt", import.meta.url), "utf8"),
);

/// The file names of the themes the app comes with, from the file beside this one.
export const builtInThemeNames = parseBuiltInThemes(
  readFileSync(new URL("./builtin-themes.txt", import.meta.url), "utf8"),
);
