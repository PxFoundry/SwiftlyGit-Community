// Run with: node --test scripts/test/*.test.mjs
// The same cases as the app's EditorThemeFileTests and ThemeNameCheckTests,
// so the app and the server turn down exactly the same themes.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ThemeError,
  blockedWords,
  builtInThemeNames,
  containsBlockedWord,
  decodeTheme,
  encodeTheme,
  displayName,
  foldedTokens,
  isBuiltInName,
  isDark,
  isScopeKey,
  maximumFileSize,
  nameProblem,
  parseBlockedWords,
  themeSlug,
} from "../theme-rules.mjs";

const blocked = "Choose a name without that word.";

function theme(edit = () => {}) {
  const t = {
    format: 1,
    id: "6F1C2A4B-1111-4222-8333-944455556666",
    name: "Midnight Harbor",
    author: "Sam",
    background: "#1E1E1E",
    foreground: "#D4D4D4",
    scopes: { keyword: { color: "#FF0000", bold: true } },
  };
  edit(t);
  return t;
}

/// The error decoding gives, as `[code, value]`, or null when it decodes.
function decodeError(input) {
  const text = typeof input === "string" || input instanceof Uint8Array ? input : JSON.stringify(input, null, 2);
  try {
    decodeTheme(text);
    return null;
  } catch (error) {
    assert.ok(error instanceof ThemeError, String(error));
    return error.value === undefined ? [error.code] : [error.code, error.value];
  }
}

test("a theme round-trips through its file", () => {
  const original = theme();
  assert.deepEqual(decodeTheme(encodeTheme(original)), original);
});

test("decoding uppercases colors, trims the name, and drops unknown fields", () => {
  const decoded = decodeTheme(JSON.stringify(theme((t) => {
    t.name = "  Midnight Harbor \n";
    t.background = "#1e1e1e";
    t.scopes = { comment: { color: "#abcdef", italic: true, bold: null } };
    t.extra = "dropped";
    t.basedOn = null;
  })));
  assert.equal(decoded.name, "Midnight Harbor");
  assert.equal(decoded.background, "#1E1E1E");
  assert.deepEqual(decoded.scopes, { comment: { color: "#ABCDEF", italic: true } });
  assert.equal("extra" in decoded, false);
  assert.equal("basedOn" in decoded, false);
});

test("each bad input is turned down with its reason", () => {
  assert.deepEqual(decodeError(new Uint8Array(maximumFileSize + 1)), ["tooLarge"]);
  assert.deepEqual(decodeError("[]"), ["notATheme"]);
  assert.deepEqual(decodeError("not json"), ["notATheme"]);
  assert.deepEqual(decodeError(theme((t) => { t.format = 2; })), ["newerFormat", 2]);
  assert.deepEqual(decodeError(theme((t) => { t.format = 0; })), ["notATheme"]);
  assert.deepEqual(decodeError(theme((t) => { t.format = "1"; })), ["notATheme"]);
  assert.deepEqual(decodeError(theme((t) => { t.name = "  "; })), ["badName"]);
  assert.deepEqual(decodeError(theme((t) => { t.name = "a".repeat(41); })), ["badName"]);
  assert.deepEqual(decodeError(theme((t) => { t.name = "a\u0007"; })), ["badName"]);
  assert.deepEqual(decodeError(theme((t) => { t.background = "#12345"; })), ["badColor", "#12345"]);
  assert.deepEqual(decodeError(theme((t) => { t.foreground = "red"; })), ["badColor", "red"]);
  const many = {};
  const letters = "abcdefghijklmnopqrstuvwxyz";
  for (let i = 0; i < 201; i++) many["k" + letters[i % 26] + letters[Math.floor(i / 26)]] = { color: "#000000" };
  assert.deepEqual(decodeError(theme((t) => { t.scopes = many; })), ["tooManyScopes"]);
});

test("a file missing a field, or with one of the wrong kind, isn't a theme", () => {
  for (const edit of [
    (t) => { delete t.id; },
    (t) => { t.id = "not-a-uuid"; },
    (t) => { delete t.name; },
    (t) => { t.name = 5; },
    (t) => { t.author = 5; },
    (t) => { delete t.background; },
    (t) => { delete t.scopes; },
    (t) => { t.scopes = []; },
    (t) => { t.scopes = { keyword: "#FF0000" }; },
    (t) => { t.scopes = { keyword: { bold: 1 } }; },
    (t) => { t.scopes = { keyword: { color: 0xff0000 } }; },
  ]) {
    assert.deepEqual(decodeError(theme(edit)), ["notATheme"], edit.toString());
  }
});

test("names 40 characters long, counted as a person sees them, are fine", () => {
  assert.equal(decodeError(theme((t) => { t.name = "a".repeat(40); })), null);
  assert.equal(decodeError(theme((t) => { t.name = "é".normalize("NFD").repeat(40); })), null);
  assert.equal(decodeError(theme((t) => { t.name = "👍🏽".repeat(40); })), null);
});

test("scope keys and colors can't inject CSS", () => {
  assert.deepEqual(decodeError(theme((t) => { t.scopes = { "keyword{}": { color: "#000000" } }; })), ["badScope", "keyword{}"]);
  assert.deepEqual(decodeError(theme((t) => { t.scopes = { "a b": { bold: true } }; })), ["badScope", "a b"]);
  assert.deepEqual(decodeError(theme((t) => { t.scopes = { "a..b": { bold: true } }; })), ["badScope", "a..b"]);
  assert.deepEqual(decodeError(theme((t) => { t.scopes = { keyword: { color: "#fff;}x{" } }; })), ["badColor", "#fff;}x{"]);
  assert.deepEqual(decodeError(theme((t) => { t.background = "#\uFF21\uFF22\uFF23\uFF24\uFF25\uFF26"; })), ["badColor", "#\uFF21\uFF22\uFF23\uFF24\uFF25\uFF26"]);
});

test("scope key rules", () => {
  for (const key of ["selector-tag", "title.class_", "keyword", "_a-b.c"]) assert.equal(isScopeKey(key), true, key);
  for (const key of ["-a", "a.-b", "a b", "A", "", "a.", "a..b", "1a"]) assert.equal(isScopeKey(key), false, key);
});

test("names with invisible formatting are turned down", () => {
  for (const name of ["Dark\u202EMode", "Zero\u200BWidth", "Bom\uFEFFName", "\uFEFFLeading", "Next\u0085Line"]) {
    assert.deepEqual(decodeError(theme((t) => { t.name = name; })), ["badName"], JSON.stringify(name));
  }
});

test("names with other invisible or odd characters are turned down", () => {
  const names = ["Line\u2028Break", "Para\u2029Break", "Private\uE000Use", "Private\u{F0000}Plane", "Unassigned\u0378Here",
    "Unassigned\u{E0080}Tag", "Filler\u115FA", "Filler\u1160B", "Filler\u3164C", "Filler\uFFA0D"];
  for (const name of names) {
    assert.deepEqual(decodeError(theme((t) => { t.name = name; })), ["badName"], JSON.stringify(name));
  }
  assert.equal(decodeError(theme((t) => { t.name = "Café 한글 Nuit"; })), null);
});

test("the name is trimmed of the same spaces and line breaks the app trims", () => {
  assert.equal(decodeTheme(JSON.stringify(theme((t) => { t.name = "\u00A0\u3000Harbor\u0085\u2028\t"; }))).name, "Harbor");
});

test("error messages are the app's", () => {
  assert.equal(new ThemeError("tooLarge").message, "This theme file is too large. Theme files can be up to 32 KB.");
  assert.equal(new ThemeError("notATheme").message, "This file isn't a SwiftlyGit theme.");
  assert.equal(new ThemeError("newerFormat", 2).message, "This theme was made by a newer version of SwiftlyGit. Update SwiftlyGit to use it.");
  assert.equal(new ThemeError("badName").message, "A theme's name must be 1 to 40 characters, with no hidden or unusual characters.");
  assert.equal(new ThemeError("badColor", "red").message, "\u201Cred\u201D isn't a color. Colors look like #RRGGBB.");
  assert.equal(new ThemeError("badScope", "a b").message, "\u201Ca b\u201D isn't a kind of code a theme can color.");
  assert.equal(new ThemeError("tooManyScopes").message, "A theme can color at most 200 kinds of code.");
});

test("darkness", () => {
  assert.equal(isDark("#282c34"), true);
  assert.equal(isDark("#ffffff"), false);
  assert.equal(isDark("#808080"), false);
});

test("slug", () => {
  assert.equal(themeSlug("Midnight Harbor!"), "midnight-harbor");
  assert.equal(themeSlug("Ünïcode"), "unicode");
  assert.equal(themeSlug("!!!"), "theme");
  assert.equal(themeSlug("  Dark 2000 -- Pro  "), "dark-2000-pro");
});

test("the encoded file has its keys in order and nothing unset", () => {
  const text = encodeTheme(theme((t) => { t.basedOn = undefined; }));
  assert.equal(text, `{
  "author": "Sam",
  "background": "#1E1E1E",
  "foreground": "#D4D4D4",
  "format": 1,
  "id": "6F1C2A4B-1111-4222-8333-944455556666",
  "name": "Midnight Harbor",
  "scopes": {
    "keyword": {
      "bold": true,
      "color": "#FF0000"
    }
  }
}
`);
});

// MARK: The name check (ThemeNameCheckTests)

function listWord(longerThan) {
  const word = [...blockedWords].sort().find((w) => w.length > longerThan);
  assert.ok(word);
  return word;
}

test("the list loads", () => {
  assert.ok(blockedWords.size > 300);
});

test("fine names", () => {
  for (const name of ["Midnight Harbor", "Scunthorpe Sunset", "Dark 2000", "Café Noir"]) {
    assert.equal(nameProblem(name), null, name);
  }
});

test("a blocked word, and one with look-alike substitutions", () => {
  const word = listWord(5);
  assert.equal(nameProblem(`My ${word} Theme`), blocked);
  assert.equal(nameProblem(word.toUpperCase()), blocked);
  const substituted = word.replaceAll("e", "3").replaceAll("a", "4");
  assert.notEqual(substituted, word, "pick a list word with an e or an a");
  assert.equal(nameProblem(substituted), blocked);
});

test("ordinary words containing list words pass", () => {
  const names = ["Twinkle", "Thorny", "Basement", "Amusement", "Trimming", "Scraping", "Thumping",
    "Therapist", "Socialist", "Escort", "Spunky", "Negroni", "Skeeter", "Pubescent",
    "Mass Hole Sunset"];
  for (const name of names) {
    // A name that is itself a whole list entry is blocked on purpose.
    if (blockedWords.has(name.toLowerCase().replace(/[^\p{L}]/gu, ""))) continue;
    assert.equal(nameProblem(name), null, name);
  }
});

test("a spaced-out list word is blocked", () => {
  const word = listWord(4);
  assert.equal(nameProblem([...word].join(" ")), blocked);
  assert.equal(nameProblem([...word].join("-")), blocked);
});

test("short words only match whole words", () => {
  const short = [...blockedWords].find((w) => w.length === 3);
  assert.ok(short);
  assert.equal(nameProblem(`Big ${short}`), blocked);
  assert.equal(nameProblem(`Big${short}ger`), null);
});

test("letters the app's case folding spells out are spelled out here too", () => {
  const words = parseBlockedWords("asshole\nfluffy\nfiesta\nstoked\nbaffled\noffice\n");
  for (const name of ["a\u00DFhole", "A\u1E9EHOLE", "a\u017F\u017Fhole", "flu\uFB00y", "\uFB02uffy", "\uFB01esta",
    "\uFB05oked", "\uFB06oked", "ba\uFB04ed", "o\uFB03ce"]) {
    assert.equal(containsBlockedWord(name, words), true, name);
  }
  assert.deepEqual(foldedTokens("Stra\u00DFe \uFB01ne"), ["strasse", "fine"]);
  // The slug folds accents only, as the app's does.
  assert.equal(themeSlug("Stra\u00DFe"), "stra-e");
  assert.equal(nameProblem("a\u00DFhole"), blocked);
});

test("the rarer expansions of the app's case folding are spelled out too", () => {
  // \u0149 folds to \u02BC + n and \u1E9A to a + \u02BE; the modifier letter splits the word.
  assert.deepEqual(foldedTokens("x\u0149ice"), ["x", "nice"]);
  assert.equal(containsBlockedWord("\u0149ice", parseBlockedWords("nice\n")), true);
  assert.deepEqual(foldedTokens("\u1E9Asshole"), ["a", "sshole"]);
  assert.equal(nameProblem("\u1E9Asshole"), blocked);
});

test("marks the app's folding removes don't split a word", () => {
  for (const name of ["as\u{1F3FB}shole", "as\u{1F3FF}shole", "as\uFF9Eshole", "as\uFF9Fshole", "as\u200Cshole", "as\u09BEshole"]) {
    assert.deepEqual(foldedTokens(name), ["asshole"], JSON.stringify(name));
    assert.equal(nameProblem(name), blocked, JSON.stringify(name));
  }
  // A spacing vowel sign stays with its letter, as in the app, so that letter
  // isn't ASCII any more.
  assert.deepEqual(foldedTokens("as\u093Eshole"), ["a", "shole"]);
  assert.equal(themeSlug("Thumbs\u{1F44D}\u{1F3FD} Up"), "thumbs-up");
  assert.equal(themeSlug("ab\u{1F3FB}cd"), "abcd");
});

test("accents and capitals are folded before matching", () => {
  const words = parseBlockedWords("# comment\n\n  Bad Word \nnaïve\n");
  assert.deepEqual([...words].sort(), ["badword", "naive"]);
  assert.equal(containsBlockedWord("NAÏVE colors", words), true);
  assert.equal(containsBlockedWord("B4D W0RD", words), true);
  assert.equal(containsBlockedWord("Badwords", words), false);
});

/// A mild entry, so the list's actual contents are pinned without spelling
/// out anything worse here.
test("a known entry is blocked", () => {
  assert.ok(blockedWords.has("bollocks"));
  assert.equal(nameProblem("Bollocks Blue"), blocked);
});

test("escort is an ordinary word", () => {
  assert.equal(blockedWords.has("escort"), false);
  assert.equal(nameProblem("Escort"), null);
});

test("a phrase is blocked only as the whole name, not inside a longer one", () => {
  const words = parseBlockedWords("# comment\nblue moon\nfoo\n");
  assert.deepEqual([...words].sort(), ["bluemoon", "foo"]);
  assert.equal(containsBlockedWord("Blue Moon", words), true);
  assert.equal(containsBlockedWord("Bl\u00FCe-Mo0n", words), true);
  assert.equal(containsBlockedWord("b l u e m o o n", words), true);
  assert.equal(containsBlockedWord("Once in a Blue Moon Theme", words), false);
  assert.equal(containsBlockedWord("Blue Moon Night", words), false);
});

test("ordinary names that only contain a listed phrase pass", () => {
  const cases = [["Big Black Night", "big black"], ["Tainted Love Theme", "tainted love"],
    ["Girl On Fire", "girl on"], ["Strip Club Neon", "strip club"], ["Hard Core Blue", "hard core"]];
  for (const [name, phrase] of cases) {
    assert.ok(blockedWords.has(phrase.replaceAll(" ", "")), `${phrase} is on the list`);
    assert.equal(nameProblem(name), null, name);
  }
  // The phrase as the whole name is still blocked.
  assert.equal(nameProblem("Tainted Love"), blocked);
  assert.equal(nameProblem("Strip Club"), blocked);
});

// MARK: Built-in theme names

const builtIn = "A built-in theme already has that name.";

test("the built-in theme list loads", () => {
  assert.ok(builtInThemeNames.length > 200);
  assert.ok(builtInThemeNames.includes("atom-one-dark"));
  assert.ok(builtInThemeNames.every((name) => /^[a-z0-9][a-z0-9_-]*$/.test(name)));
});

test("a built-in theme's name is shown as the app shows it", () => {
  assert.equal(displayName("atom-one-dark"), "Atom One Dark");
  assert.equal(displayName("base16_tomorrow-night"), "Base16 Tomorrow Night");
  assert.equal(displayName("1c-light"), "1c Light");
});

test("a built-in theme's name is taken", () => {
  assert.equal(nameProblem("Atom One Dark"), builtIn);
  assert.equal(nameProblem("atom one dark"), builtIn);
  assert.equal(nameProblem("Atom One Darker"), null);
  assert.equal(new ThemeError("builtInName").message, builtIn);
});

test("built-in names compare without accents, case, or extra spaces", () => {
  assert.equal(nameProblem("  \u00C1tom   One\tD\u00E1rk "), builtIn);
  assert.equal(nameProblem("GITH\u00DCB"), builtIn);
  assert.equal(isBuiltInName("Atom\u00A0One Dark"), true);
  assert.equal(isBuiltInName("AtomOne Dark"), false);
});

test("a blocked word is reported before a built-in name", () => {
  assert.equal(isBuiltInName("Nord", ["nord"]), true);
  assert.equal(nameProblem("Bollocks"), blocked);
});
