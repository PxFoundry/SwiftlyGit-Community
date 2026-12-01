// Run with: node --test scripts/test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildIndex, writeIndex } from "../build-index.mjs";
import { checkThemeFile } from "../check-theme-file.mjs";
import { encodeTheme } from "../theme-rules.mjs";

function theme(name, background = "#1E1E1E", id = "6F1C2A4B-1111-4222-8333-944455556666") {
  return { format: 1, id, name, author: "sam", background, foreground: "#D4D4D4", scopes: { keyword: { color: "#81A1C1", bold: true } } };
}

function folder(files) {
  const root = mkdtempSync(join(tmpdir(), "community-"));
  const themes = join(root, "themes");
  mkdirSync(themes);
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(themes, name), typeof content === "string" ? content : encodeTheme(content));
  }
  return { root, themes };
}

const now = new Date("2026-12-01T10:00:00Z");

test("the index lists themes by name ignoring case, with isDark and the whole theme", () => {
  const { themes } = folder({
    "zebra.swiftlytheme": theme("Zebra", "#FFFFFF"),
    "apple.swiftlytheme": theme("apple"),
    "midnight-harbor.swiftlytheme": theme("Midnight Harbor"),
  });
  const index = buildIndex(themes, now);
  assert.equal(index.format, 1);
  assert.equal(index.updated, "2026-12-01T10:00:00.000Z");
  assert.deepEqual(index.themes.map((entry) => [entry.file, entry.isDark]), [
    ["apple.swiftlytheme", true],
    ["midnight-harbor.swiftlytheme", true],
    ["zebra.swiftlytheme", false],
  ]);
  assert.equal(index.themes[1].theme.name, "Midnight Harbor");
  assert.deepEqual(index.themes[1].theme.scopes.keyword, { bold: true, color: "#81A1C1" });
});

test("a theme that fails its checks is skipped with a warning", () => {
  const { themes } = folder({
    "good.swiftlytheme": theme("Good"),
    "wrong-name.swiftlytheme": theme("Something Else"),
    "broken.swiftlytheme": "{ not json",
    "bad-color.swiftlytheme": { ...theme("Bad Color"), background: "red" },
    "notes.txt": "ignored",
  });
  const warnings = [];
  const index = buildIndex(themes, now, (message) => warnings.push(message));
  assert.deepEqual(index.themes.map((entry) => entry.file), ["good.swiftlytheme"]);
  assert.equal(warnings.length, 3);
});

test("a file must be named after its theme's name", () => {
  const { themes } = folder({ "other.swiftlytheme": theme("Midnight Harbor") });
  const { problem } = checkThemeFile(join(themes, "other.swiftlytheme"));
  assert.match(problem, /midnight-harbor\.swiftlytheme/);
});

test("a blocked word in the name is refused", () => {
  const { themes } = folder({ "fuck.swiftlytheme": theme("Fuck") });
  assert.ok(checkThemeFile(join(themes, "fuck.swiftlytheme")).problem);
});

test("a built-in theme's name is refused", () => {
  const { themes } = folder({ "atom-one-dark.swiftlytheme": theme("Atom One Dark") });
  assert.equal(checkThemeFile(join(themes, "atom-one-dark.swiftlytheme")).problem,
    "A built-in theme already has that name. Choose another name.");
});

test("a symbolic link or a folder named like a theme is refused, and left out of the index", () => {
  const { root, themes } = folder({ "good.swiftlytheme": theme("Good") });
  writeFileSync(join(root, "elsewhere.swiftlytheme"), encodeTheme(theme("Elsewhere")));
  symlinkSync(join(root, "elsewhere.swiftlytheme"), join(themes, "elsewhere.swiftlytheme"));
  symlinkSync(join(root, "missing"), join(themes, "broken.swiftlytheme"));
  mkdirSync(join(themes, "folder.swiftlytheme"));
  for (const file of ["elsewhere.swiftlytheme", "broken.swiftlytheme"]) {
    assert.equal(checkThemeFile(join(themes, file)).problem, "A theme must be a file itself, not a symbolic link.", file);
  }
  assert.equal(checkThemeFile(join(themes, "folder.swiftlytheme")).problem, "A theme must be a regular file.");
  const warnings = [];
  const index = buildIndex(themes, now, (message) => warnings.push(message));
  assert.deepEqual(index.themes.map((entry) => entry.file), ["good.swiftlytheme"]);
  assert.equal(warnings.length, 3);
});

test("index.json is rewritten only when the themes change", () => {
  const { root, themes } = folder({ "good.swiftlytheme": theme("Good") });
  const indexPath = join(root, "index.json");
  assert.equal(writeIndex(themes, indexPath, now), true);
  const first = readFileSync(indexPath, "utf8");
  assert.equal(writeIndex(themes, indexPath, new Date("2027-01-01T00:00:00Z")), false);
  assert.equal(readFileSync(indexPath, "utf8"), first);
  writeFileSync(join(themes, "fresh.swiftlytheme"), encodeTheme(theme("Fresh")));
  assert.equal(writeIndex(themes, indexPath, new Date("2027-01-01T00:00:00Z")), true);
  assert.equal(JSON.parse(readFileSync(indexPath, "utf8")).themes.length, 2);
});
