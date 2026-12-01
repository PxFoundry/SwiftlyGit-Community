// Run with: node --test scripts/test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { annotationText, sortPaths } from "../validate.mjs";

test("every file directly in themes/ named .swiftlytheme is checked, spaces and accents included", () => {
  const paths = ["themes/a.swiftlytheme", "themes/my theme.swiftlytheme", "themes/café.swiftlytheme", "themes/we*ird.swiftlytheme"];
  assert.deepEqual(sortPaths(paths), { themes: paths, problems: [] });
});

test("anything else under themes/ is a problem, except .gitkeep", () => {
  const { themes, problems } = sortPaths([
    "themes/.gitkeep",
    "themes/notes.md",
    "themes/sub/x.swiftlytheme",
    "themes/x.swiftlytheme.txt",
    "themes/.swiftlytheme/y",
  ]);
  assert.deepEqual(themes, []);
  assert.deepEqual(problems.map((p) => p.path), [
    "themes/notes.md",
    "themes/sub/x.swiftlytheme",
    "themes/x.swiftlytheme.txt",
    "themes/.swiftlytheme/y",
  ]);
});

test("paths outside themes/ are ignored", () => {
  assert.deepEqual(sortPaths(["README.md", "scripts/validate.mjs", "themes-old/a.txt"]), { themes: [], problems: [] });
});

test("annotation text encodes %, carriage returns, and line breaks and drops other control characters", () => {
  assert.equal(annotationText("100% a\r\nb\u0007c\u001Bd"), "100%25 a%0D%0Abcd");
});

test("an annotation's file property also encodes colons and commas", () => {
  assert.equal(annotationText("themes/a,b:c.swiftlytheme", true), "themes/a%2Cb%3Ac.swiftlytheme");
});
