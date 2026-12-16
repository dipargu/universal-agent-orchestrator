#!/usr/bin/env node
/**
 * Zero-dependency deterministic bundler that builds `demo/` from `dashboard/`.
 *
 * Produces a classic non-module IIFE bundle (`demo/demo-bundle.js`) and synced
 * static assets (`demo/index.html`, `demo/dashboard.css`) so the public demo
 * opens reliably over both `file://` and static hosting (GitHub Pages) without
 * CORS errors, Node.js, or external dependencies.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");
const dashboardDir = resolve(repoRoot, "dashboard");
const demoDir = resolve(repoRoot, "demo");

// Topological dependency order matching `dashboard/src/`.
const MODULE_ORDER = [
  "dom-utils.js",
  "model.js",
  "policy-store.js",
  "geometry.js",
  "animator.js",
  "data-source.js",
  "graph-view.js",
  "inspector-view.js",
  "matrix-view.js",
  "activity-view.js",
  "summary-view.js",
  "controller.js",
  "main.js",
];

function stripModuleSyntax(source) {
  // Remove relative import blocks (single-line or multi-line) and leading `export ` keywords.
  let out = source.replace(
    /^\s*import\s+[\s\S]*?\s+from\s+["']\.\/[^"']+["'];?\s*$/gm,
    ""
  );
  out = out.replace(/^export\s+(?=(const|let|var|function|class)\b)/gm, "");
  return out.trim();
}

export function buildDemoAssets() {
  const chunks = [
    "// Generated from dashboard/src/ by dashboard/scripts/build-demo.mjs.",
    "// Do not edit directly; update dashboard/src/ and re-run the generator.",
    "(function () {",
    '  "use strict";',
  ];

  for (const filename of MODULE_ORDER) {
    const raw = readFileSync(resolve(dashboardDir, "src", filename), "utf8");
    const body = stripModuleSyntax(raw);
    chunks.push(`\n  // --- ${filename} ---\n`);
    chunks.push(body);
  }

  chunks.push("\n})();\n");

  const bundleJs = chunks.join("\n");
  const css = readFileSync(
    resolve(dashboardDir, "styles", "dashboard.css"),
    "utf8"
  );
  const dashboardHtml = readFileSync(
    resolve(dashboardDir, "index.html"),
    "utf8"
  );

  const demoHtml = dashboardHtml
    .replace('href="./styles/dashboard.css"', 'href="./dashboard.css"')
    .replace(
      '<script type="module" src="./src/main.js"></script>',
      '<script defer src="./demo-bundle.js"></script>'
    );

  return { bundleJs, css, demoHtml };
}

const isMain =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const { bundleJs, css, demoHtml } = buildDemoAssets();
  mkdirSync(demoDir, { recursive: true });
  writeFileSync(resolve(demoDir, "demo-bundle.js"), bundleJs, "utf8");
  writeFileSync(resolve(demoDir, "dashboard.css"), css, "utf8");
  writeFileSync(resolve(demoDir, "index.html"), demoHtml, "utf8");
  console.log("Built demo/index.html, demo/dashboard.css, and demo/demo-bundle.js");
}
