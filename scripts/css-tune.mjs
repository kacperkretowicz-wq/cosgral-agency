#!/usr/bin/env node
/**
 * CSS tune-up for the static site, applied to the source files in place
 * (the site has no build step and is deployed as-is).
 *
 *   npm run css:fix     rewrite the stylesheets
 *   npm run css:check   exit 1 if any stylesheet would change (CI)
 *
 * What it does, to every stylesheet a public page loads:
 *  1. Autoprefixer for the browsers in package.json "browserslist" (iOS 15+,
 *     Safari 15+, current Chrome/Firefox/Edge, Samsung Internet). Only adds
 *     prefixes, never removes them.
 *  2. Hover gating: rules whose :hover only decorates (colour, shadow, motion…)
 *     move into @media (hover: hover). On phones a tap otherwise leaves the
 *     element stuck in its hover look until the next tap elsewhere. Rules that
 *     reveal content (opacity, visibility, display, size, clip-path,
 *     pointer-events) are left alone, since a tap may be the only way to
 *     reach that content on touch.
 */
import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import autoprefixer from "autoprefixer";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SITE = path.join(ROOT, "designkopia/cosgral-agency");
const mode = process.argv.includes("--write") ? "write" : "check";

/* ---------- which stylesheets are live ---------- */
function publicPages() {
  const pages = ["index.html", "portfolio.html", "o-nas.html", "privacy-policy.html"];
  for (const f of fs.readdirSync(SITE)) if (/^portfolio-.*\.html$/.test(f)) pages.push(f);
  for (const f of fs.readdirSync(path.join(SITE, "uslugi"))) if (/\.html$/.test(f)) pages.push("uslugi/" + f);
  return pages;
}

function liveStylesheets() {
  const files = new Set();
  const queue = [];
  for (const page of publicPages()) {
    const html = fs.readFileSync(path.join(SITE, page), "utf8");
    for (const m of html.matchAll(/<link[^>]+rel="stylesheet"[^>]*>/g)) {
      const href = /href="([^"]+)"/.exec(m[0]);
      if (!href || /^(https?:)?\/\//.test(href[1])) continue;
      queue.push(path.normalize(path.join(SITE, path.dirname(page), href[1].split("?")[0])));
    }
  }
  while (queue.length) {
    const file = queue.shift();
    if (files.has(file) || !fs.existsSync(file)) continue;
    files.add(file);
    const css = fs.readFileSync(file, "utf8");
    for (const m of css.matchAll(/@import\s+url\(["']?([^"')]+)["']?\)/g)) {
      if (/^(https?:)?\/\//.test(m[1])) continue;
      queue.push(path.normalize(path.join(path.dirname(file), m[1].split("?")[0])));
    }
  }
  return [...files].filter((f) => !f.includes(`${path.sep}vendor${path.sep}`)).sort();
}

/* ---------- hover gating ---------- */
const REVEAL = new Set([
  "opacity", "visibility", "display", "clip-path", "-webkit-clip-path",
  "max-height", "height", "max-width", "width", "pointer-events", "content",
]);

function insideHoverMedia(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === "atrule" && p.name === "media" && /hover|pointer/.test(p.params)) return true;
  }
  return false;
}

function isGateable(selector) {
  // Only a real :hover, never one inside :not()/:has() (those mean something else).
  if (!/:hover/.test(selector)) return false;
  if (/:(not|has|is|where)\([^)]*:hover/.test(selector)) return false;
  return true;
}

const hoverGate = () => ({
  postcssPlugin: "cosgral-hover-gate",
  Once(root) {
    const rules = [];
    root.walkRules((rule) => {
      if (rule.parent && rule.parent.type === "atrule" && /keyframes/.test(rule.parent.name)) return;
      if (!rule.selectors.some(isGateable)) return;
      if (insideHoverMedia(rule)) return;
      let reveals = false;
      rule.walkDecls((d) => { if (REVEAL.has(d.prop.toLowerCase())) reveals = true; });
      if (reveals) return;
      rules.push(rule);
    });
    for (const rule of rules) {
      const hoverSel = rule.selectors.filter(isGateable);
      const otherSel = rule.selectors.filter((s) => !isGateable(s));
      const media = postcss.atRule({ name: "media", params: "(hover: hover)" });
      media.raws.before = rule.raws.before;
      if (otherSel.length) {
        const clone = rule.clone({ selectors: hoverSel });
        clone.raws.before = "\n  ";
        media.append(clone);
        rule.selectors = otherSel;
        rule.after(media);
      } else {
        rule.replaceWith(media);
        rule.raws.before = "\n  ";
        media.append(rule);
      }
    }
  },
});
hoverGate.postcss = true;

/* ---------- run ---------- */
const processor = postcss([autoprefixer({ remove: false, grid: false, flexbox: "no-2009" }), hoverGate()]);
const changed = [];
for (const file of liveStylesheets()) {
  const src = fs.readFileSync(file, "utf8");
  const out = (await processor.process(src, { from: file, to: file, map: false })).css;
  if (out !== src) {
    changed.push(path.relative(ROOT, file));
    if (mode === "write") fs.writeFileSync(file, out);
  }
}

if (mode === "write") {
  console.log(changed.length ? `Updated ${changed.length} stylesheet(s):\n  ${changed.join("\n  ")}` : "All stylesheets already tuned.");
} else if (changed.length) {
  console.error(`These stylesheets need \`npm run css:fix\`:\n  ${changed.join("\n  ")}`);
  process.exit(1);
} else {
  console.log("CSS check passed.");
}
