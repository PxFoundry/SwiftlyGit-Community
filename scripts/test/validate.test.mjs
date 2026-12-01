// Run with: node --test scripts/test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { annotationText, changedPaths, sortPaths } from "../validate.mjs";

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

test("a theme added, changed, renamed, or made a symbolic link is listed; a deleted one isn't", () => {
  const root = mkdtempSync(join(tmpdir(), "community-git-"));
  const git = (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args],
    { cwd: root, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  mkdirSync(join(root, "themes"));
  for (const name of ["changed", "linked", "renamed", "deleted"]) writeFileSync(join(root, "themes", `${name}.swiftlytheme`), `${name}\n`);
  git("add", "-A");
  git("commit", "-q", "-m", "base");
  git("update-ref", "refs/remotes/origin/main", "HEAD");

  writeFileSync(join(root, "themes", "added.swiftlytheme"), "added\n");
  writeFileSync(join(root, "themes", "changed.swiftlytheme"), "changed again\n");
  rmSync(join(root, "themes", "linked.swiftlytheme"));
  symlinkSync("/etc/hosts", join(root, "themes", "linked.swiftlytheme"));
  git("mv", "themes/renamed.swiftlytheme", "themes/moved.swiftlytheme");
  git("rm", "-q", "themes/deleted.swiftlytheme");
  git("add", "-A");
  git("commit", "-q", "-m", "change");

  assert.deepEqual(changedPaths("main", root).sort(), [
    "themes/added.swiftlytheme",
    "themes/changed.swiftlytheme",
    "themes/linked.swiftlytheme",
    "themes/moved.swiftlytheme",
  ]);
});
