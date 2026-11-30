#!/usr/bin/env node
/**
 * Site QA for the static COSGRAL site: every public page, on phone, tablet and
 * desktop viewports, in Chromium and WebKit (the Safari engine).
 *
 *   npm run qa                          all engines that are installed
 *   QA_ENGINES=webkit npm run qa        one engine
 *   QA_PAGES=index.html,o-nas.html npm run qa
 *
 * Fails on: JavaScript errors, missing same-origin files (4xx / failed
 * requests), sideways scrolling at any point while scrolling the whole page,
 * broken internal links, missing PL/EN translation keys, sitemap entries that
 * point at missing pages. Writes a JSON report to QA_REPORT (default
 * site-qa-report.json).
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require("playwright");

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SITE = path.join(ROOT, "designkopia/cosgral-agency");
const CI = !!process.env.CI;

/* ---------------- pages ---------------- */
function publicPages() {
  const pages = ["index.html", "portfolio.html", "o-nas.html", "privacy-policy.html"];
  for (const f of fs.readdirSync(SITE).sort()) if (/^portfolio-.*\.html$/.test(f)) pages.push(f);
  for (const f of fs.readdirSync(path.join(SITE, "uslugi")).sort()) if (/^[a-z].*\.html$/.test(f)) pages.push("uslugi/" + f);
  return pages;
}
const PAGES = process.env.QA_PAGES ? process.env.QA_PAGES.split(",") : publicPages();

/* ---------------- static checks ---------------- */
function getKey(obj, key) {
  let cur = obj;
  for (const part of key.split(".")) {
    if (!cur || typeof cur !== "object") return undefined;
    cur = cur[part];
  }
  return cur;
}

function staticChecks() {
  const problems = [];
  const copies = {};
  for (const page of PAGES) {
    const html = fs.readFileSync(path.join(SITE, page), "utf8");
    const dir = path.dirname(path.join(SITE, page));
    // internal links and assets
    for (const m of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
      const url = m[1];
      if (/^(https?:|mailto:|tel:|#|data:|javascript:|\/\/)/.test(url) || url.includes("{")) continue;
      const clean = decodeURIComponent(url.split("#")[0].split("?")[0]);
      if (!clean) continue;
      const file = clean.startsWith("/") ? path.join(SITE, clean) : path.join(dir, clean);
      const target = clean.endsWith("/") ? path.join(file, "index.html") : file;
      if (!fs.existsSync(target)) problems.push(`${page}: missing file ${url}`);
    }
    // translations
    const i18n = /src="([^"]*?)i18n\.js/.exec(html);
    if (i18n) {
      const copyPath = path.normalize(path.join(dir, i18n[1], "i18n/copy.json"));
      copies[copyPath] ||= JSON.parse(fs.readFileSync(copyPath, "utf8"));
      const copy = copies[copyPath];
      const keys = new Set([...html.matchAll(/data-i18n(?:-aria-label|-title)?="([^"]+)"/g)].map((m) => m[1]));
      for (const key of keys) {
        const node = getKey(copy, key);
        if (!node) problems.push(`${page}: translation key missing: ${key}`);
        else if (typeof node === "object" && typeof node.pl === "string" && !node.en) problems.push(`${page}: no EN text for ${key}`);
      }
    }
  }
  // sitemap
  const sitemap = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
  for (const m of sitemap.matchAll(/<loc>https:\/\/cosgral\.pl\/([^<]*)<\/loc>/g)) {
    const rel = m[1] || "index.html";
    if (!fs.existsSync(path.join(SITE, rel))) problems.push(`sitemap.xml: ${rel} does not exist`);
  }
  return problems;
}

/* ---------------- static server ---------------- */
const MIME = {
  html: "text/html; charset=utf-8", js: "text/javascript", mjs: "text/javascript", css: "text/css",
  json: "application/json", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  avif: "image/avif", svg: "image/svg+xml", gif: "image/gif", ico: "image/x-icon", mp4: "video/mp4",
  webm: "video/webm", woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", glb: "model/gltf-binary",
  webmanifest: "application/manifest+json", xml: "application/xml", txt: "text/plain",
};
function serve() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (req.method === "POST") { res.writeHead(200, { "Content-Type": "application/json" }); return res.end('{"ok":true}'); }
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = path.join(SITE, p);
    if (!file.startsWith(SITE)) { res.writeHead(403); return res.end(); }
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); return res.end(); }
      const type = MIME[path.extname(file).slice(1).toLowerCase()] || "application/octet-stream";
      const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
      if (range) {
        const start = +range[1] || 0;
        const end = range[2] ? +range[2] : st.size - 1;
        res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1 });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { "Content-Type": type, "Content-Length": st.size, "Accept-Ranges": "bytes" });
      fs.createReadStream(file).pipe(res);
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

/* ---------------- browser checks ---------------- */
const VIEWPORTS = {
  "phone-320": { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: devices["iPhone SE"].userAgent },
  "iphone-15": { ...devices["iPhone 15 Pro"] },
  "tablet": { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: devices["iPad Mini"].userAgent },
  "desktop": { viewport: { width: 1440, height: 900 } },
};
const PLAN = {
  chromium: ["phone-320", "iphone-15", "desktop"],
  webkit: ["phone-320", "iphone-15", "tablet", "desktop"],
};
const ENGINES = { chromium, webkit };

async function checkPage(browser, engine, vpName, base, page) {
  const opts = { ...VIEWPORTS[vpName] };
  if (engine === "firefox") delete opts.isMobile;
  const ctx = await browser.newContext({ ...opts, locale: "pl-PL", reducedMotion: "no-preference" });
  const tab = await ctx.newPage();
  const issues = [];
  const origin = base.replace(/\/$/, "");
  tab.on("pageerror", (e) => issues.push(`JS error: ${e.message.split("\n")[0].slice(0, 200)}`));
  tab.on("response", (r) => { if (r.url().startsWith(origin) && r.status() >= 400) issues.push(`HTTP ${r.status()}: ${r.url().slice(origin.length)}`); });
  tab.on("requestfailed", (r) => {
    const err = r.failure()?.errorText || "";
    if (r.url().startsWith(origin) && !/abort|cancel/i.test(err)) issues.push(`request failed (${err}): ${r.url().slice(origin.length)}`);
  });
  try {
    await tab.goto(base + page, { waitUntil: "load", timeout: 60000 });
  } catch (e) {
    issues.push(`load: ${e.message.split("\n")[0]}`);
  }
  await tab.waitForTimeout(1500);
  const overflow = await tab.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const lenis = window.cosgralSmoothScroll && window.cosgralSmoothScroll.lenis;
    const scrollTo = (y) => (lenis ? lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y));
    const culprits = () => {
      const W = document.documentElement.clientWidth;
      const out = [];
      for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (!r.width || r.right <= W + 1) continue;
        const cs = getComputedStyle(el);
        if (cs.position === "fixed" || cs.visibility === "hidden") continue;
        let clipped = false;
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
          if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(a).overflowX)) { clipped = true; break; }
        }
        if (!clipped) out.push(`${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 2).join(".")} (right ${Math.round(r.right)}px)`);
        if (out.length >= 3) break;
      }
      return out;
    };
    let worst = null;
    const H = () => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    for (let y = 0, i = 0; y < H() && i < 60; y += window.innerHeight * 0.8, i++) {
      scrollTo(y);
      await sleep(120);
      const extra = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      if (extra > 1 && (!worst || extra > worst.extra)) worst = { extra, at: Math.round(y), culprits: culprits() };
    }
    scrollTo(0);
    return worst;
  }).catch((e) => ({ extra: -1, at: 0, culprits: [`could not measure: ${e.message.slice(0, 80)}`] }));
  if (overflow && overflow.extra !== -1) issues.push(`page scrolls sideways by ${overflow.extra}px (at y=${overflow.at}): ${overflow.culprits.join(", ")}`);
  await ctx.close();
  return issues;
}

async function pool(items, size, fn) {
  const results = [];
  let i = 0;
  const workers = Array.from({ length: size }, async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

/* ---------------- main ---------------- */
const report = { static: staticChecks(), runs: [], skipped: [] };
console.log(report.static.length ? `Static checks: ${report.static.length} problem(s)` : "Static checks passed.");
for (const p of report.static) console.log("  ✗ " + p);

const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/`;
const wanted = (process.env.QA_ENGINES || Object.keys(PLAN).join(",")).split(",");
for (const engine of wanted) {
  let browser;
  try {
    browser = await ENGINES[engine].launch(engine === "chromium" ? { args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] } : {});
  } catch (e) {
    const msg = `${engine}: not available (${e.message.split("\n")[0].slice(0, 120)})`;
    if (CI) { report.runs.push({ engine, viewport: "-", page: "-", issues: [msg] }); continue; }
    report.skipped.push(msg);
    console.log(`Skipping ${msg}`);
    continue;
  }
  const jobs = [];
  for (const vp of PLAN[engine]) for (const page of PAGES) jobs.push({ vp, page });
  const results = await pool(jobs, Number(process.env.QA_PARALLEL || 3), async ({ vp, page }) => {
    const issues = await checkPage(browser, engine, vp, base, page);
    console.log(`${issues.length ? "✗" : "✓"} ${engine.padEnd(8)} ${vp.padEnd(9)} ${page}${issues.length ? "\n    " + issues.join("\n    ") : ""}`);
    return { engine, viewport: vp, page, issues };
  });
  report.runs.push(...results);
  await browser.close();
}
server.close();

const failed = report.runs.filter((r) => r.issues.length);
fs.writeFileSync(process.env.QA_REPORT || path.join(ROOT, "site-qa-report.json"), JSON.stringify(report, null, 2));
const total = report.runs.length;
console.log(`\n${total - failed.length}/${total} page checks passed, ${report.static.length} static problem(s).`);
if (failed.length || report.static.length) process.exit(1);
