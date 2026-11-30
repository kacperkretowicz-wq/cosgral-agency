#!/usr/bin/env node
/**
 * Bump ?v= on every reference to an asset that changed, so browsers (and
 * SEOHOST's 7-day cache) fetch the new copy instead of a stale one.
 *
 *   npm run bump                 assets changed vs origin/main
 *   npm run bump -- <git-ref>    assets changed vs that ref
 *
 * Looks at .css/.js/.json files under designkopia/cosgral-agency and rewrites
 * src/href="…file?v=…" in the public HTML pages (and url(…) imports in CSS).
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SITE = "designkopia/cosgral-agency";
const base = process.argv[2] || "origin/main";

const changed = execFileSync("git", ["diff", "--name-only", base, "--", SITE], { cwd: ROOT, encoding: "utf8" })
  .split("\n")
  .concat(execFileSync("git", ["ls-files", "--others", "--exclude-standard", SITE], { cwd: ROOT, encoding: "utf8" }).split("\n"))
  .filter((f) => /\.(css|js|mjs|json)$/.test(f) && !/manifest\.json$|\/vendor\//.test(f) && fs.existsSync(path.join(ROOT, f)));
// copy.json is fetched by i18n.js with i18n.js's own ?v, so bump the loader too.
if (changed.includes(`${SITE}/i18n/copy.json`) && !changed.includes(`${SITE}/i18n.js`)) changed.push(`${SITE}/i18n.js`);
if (!changed.length) {
  console.log("No changed assets.");
  process.exit(0);
}

const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "") + "b" + Date.now().toString(36).slice(-4);
const pages = fs
  .readdirSync(path.join(ROOT, SITE))
  .filter((f) => /\.html$/.test(f))
  .concat(fs.readdirSync(path.join(ROOT, SITE, "uslugi")).filter((f) => /\.html$/.test(f)).map((f) => "uslugi/" + f));

let total = 0;
for (const page of pages) {
  const file = path.join(ROOT, SITE, page);
  const dir = path.dirname(file);
  let html = fs.readFileSync(file, "utf8");
  let count = 0;
  html = html.replace(/((?:src|href)=")([^"?#]+\.(?:css|js|mjs|json))(\?v=[^"]*)?"/g, (all, pre, ref) => {
    if (/^(https?:)?\/\//.test(ref)) return all;
    const target = path.relative(ROOT, path.normalize(path.join(dir, ref)));
    if (!changed.includes(target)) return all;
    count++;
    return `${pre}${ref}?v=${stamp}"`;
  });
  if (count) {
    fs.writeFileSync(file, html);
    total += count;
  }
}
console.log(`Bumped ${total} reference(s) to ${changed.length} changed asset(s) -> ?v=${stamp}`);
