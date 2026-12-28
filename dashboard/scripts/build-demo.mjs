#!/usr/bin/env node
/**
 * Zero-dependency deterministic bundler that builds the public web edition (`demo/`)
 * and browser core ESM bridge (`dashboard/src/uao-browser-core.js`) from `dist/` and `dashboard/`.
 *
 * Swaps `core/platform.js` with `core/platform.browser.js` so zero Node.js-only modules,
 * providers, or Control Center endpoints are ever bundled into the public web edition.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..", "..");
const distDir = resolve(repoRoot, "dist");
const dashboardDir = resolve(repoRoot, "dashboard");
const demoDir = resolve(repoRoot, "demo");

// Compiled TypeScript core + browser modules (strictly excludes providers/ and control-center/).
const BROWSER_CORE_MODULES = [
  { id: "core/platform.js", distRel: "core/platform.browser.js" },
  { id: "core/errors.js", distRel: "core/errors.js" },
  { id: "core/runtime.js", distRel: "core/runtime.js" },
  { id: "core/immutable.js", distRel: "core/immutable.js" },
  { id: "core/sanitization.js", distRel: "core/sanitization.js" },
  { id: "core/task-state-machine.js", distRel: "core/task-state-machine.js" },
  { id: "core/agent-registry.js", distRel: "core/agent-registry.js" },
  { id: "core/task-registry.js", distRel: "core/task-registry.js" },
  { id: "core/provider-registry.js", distRel: "core/provider-registry.js" },
  { id: "core/permission-engine.js", distRel: "core/permission-engine.js" },
  { id: "core/permission-audit-log.js", distRel: "core/permission-audit-log.js" },
  { id: "core/shared-context-store.js", distRel: "core/shared-context-store.js" },
  { id: "core/registry-views.js", distRel: "core/registry-views.js" },
  { id: "core/telemetry.js", distRel: "core/telemetry.js" },
  { id: "core/efficiency.js", distRel: "core/efficiency.js" },
  { id: "core/task-engine.js", distRel: "core/task-engine.js" },
  { id: "core/index.js", distRel: "core/index.js" },
  { id: "browser/browser-provider.js", distRel: "browser/browser-provider.js" },
  { id: "browser/browser-workspace.js", distRel: "browser/browser-workspace.js" },
  { id: "browser/index.js", distRel: "browser/index.js" },
];

// Topological dependency order matching `dashboard/src/`.
const MODULE_ORDER = [
  "uao-browser-core.js",
  "dom-utils.js",
  "model.js",
  "graph-layout.js",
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
  "workspace-file.js",
  "workspace-storage.js",
  "workspace-menu.js",
  "dock-layout-model.js",
  "dock-interactions.js",
  "workspace-layout.js",
  "value-demo.js",
  "web-workbench.js",
  "main.js",
];

const FORBIDDEN_BUNDLE_PATTERNS = [
  { label: "node: builtin import", pattern: /["']node:[a-z0-9_/-]+["']/i },
  { label: "CoreDataSource", pattern: /\bCoreDataSource\b/ },
  { label: "local Control Center API path", pattern: /\/api\/state\b/ },
  { label: "AntigravityWslSmokeProvider", pattern: /\bAntigravityWslSmokeProvider\b/ },
  { label: "AcpProvider", pattern: /\bAcpProvider\b/ },
  { label: "child_process", pattern: /\bchild_process\b/ },
  { label: "Node Buffer.byteLength", pattern: /\bBuffer\.byteLength\b/ },
  { label: "innerHTML usage", pattern: /\.\s*innerHTML\b|["']innerHTML["']/i },
];

export function normalizeLineEndings(source) {
  return source.replace(/\r\n?/g, "\n");
}

function parseBindingList(rawSpecifiers) {
  return rawSpecifiers
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = /^([A-Za-z0-9_$]+)\s+as\s+([A-Za-z0-9_$]+)$/.exec(part);
      if (m) {
        return { imported: m[1], local: m[2] };
      }
      return { imported: part, local: part };
    });
}

/**
 * Converts clean tsc-emitted ES2022 module syntax into a scoped factory body
 * receiving `(__req, __exp)`. Fails closed on unsupported Node or external imports.
 */
function transformCompiledEsmToFactoryBody(moduleId, rawSource) {
  let code = normalizeLineEndings(rawSource).replace(
    /^\/\/# sourceMappingURL=.*$/gm,
    ""
  );
  const exportedNames = new Map(); // exportedName -> localName

  // 1. Transform `import { ... } from "...";`
  code = code.replace(
    /^\s*import\s*\{([\s\S]*?)\}\s*from\s*["']([^"']+)["'];?\s*$/gm,
    (_match, specifiers, sourcePath) => {
      if (!sourcePath.startsWith(".")) {
        throw new Error(
          `Disallowed non-relative import "${sourcePath}" in browser core module "${moduleId}".`
        );
      }
      const bindings = parseBindingList(specifiers)
        .map((b) =>
          b.imported === b.local ? b.local : `${b.imported}: ${b.local}`
        )
        .join(", ");
      return `const { ${bindings} } = __req(${JSON.stringify(sourcePath)});`;
    }
  );

  // 2. Transform `export { ... } from "...";`
  code = code.replace(
    /^\s*export\s*\{([\s\S]*?)\}\s*from\s*["']([^"']+)["'];?\s*$/gm,
    (_match, specifiers, sourcePath) => {
      if (!sourcePath.startsWith(".")) {
        throw new Error(
          `Disallowed non-relative re-export "${sourcePath}" in browser core module "${moduleId}".`
        );
      }
      const lines = parseBindingList(specifiers).map(
        (b) => `__exp.${b.local} = __re.${b.imported};`
      );
      return `{ const __re = __req(${JSON.stringify(sourcePath)}); ${lines.join(" ")} }`;
    }
  );

  // 3. Transform `export { ... };`
  code = code.replace(/^\s*export\s*\{([\s\S]*?)\};?\s*$/gm, (_m, specifiers) => {
    for (const b of parseBindingList(specifiers)) {
      exportedNames.set(b.local, b.imported);
    }
    return "";
  });

  // 4. Transform `export const|let|var|function|class NAME`
  code = code.replace(
    /^export\s+(const|let|var|function|class)\s+([A-Za-z0-9_$]+)/gm,
    (_m, keyword, name) => {
      exportedNames.set(name, name);
      return `${keyword} ${name}`;
    }
  );

  const exportLines = Array.from(exportedNames.entries()).map(
    ([expName, localName]) => `__exp.${expName} = ${localName};`
  );

  return `${code.trim()}\n${exportLines.join("\n")}\n`;
}

export function buildBrowserCoreModuleSource() {
  for (const mod of BROWSER_CORE_MODULES) {
    const absPath = resolve(distDir, mod.distRel);
    if (!existsSync(absPath)) {
      throw new Error(
        `Missing compiled module "${mod.distRel}". Run "npm run build" before building the browser edition.`
      );
    }
  }

  const lines = [
    "// Generated from dist/core/ (with platform.browser.js) and dist/browser/ by dashboard/scripts/build-demo.mjs.",
    "// Do not edit directly; modify src/ and re-run `npm run build && node dashboard/scripts/build-demo.mjs`.",
    "",
    "const __UAO_CORE_BUNDLE = (function () {",
    '  "use strict";',
    "  const __factories = Object.create(null);",
    "  const __cache = Object.create(null);",
    "  function __resolveId(fromId, spec) {",
    '    const base = fromId.split("/").slice(0, -1);',
    '    for (const seg of spec.split("/")) {',
    '      if (!seg || seg === ".") continue;',
    '      if (seg === "..") base.pop();',
    "      else base.push(seg);",
    "    }",
    '    return base.join("/");',
    "  }",
    "  function __load(id) {",
    "    if (__cache[id]) return __cache[id];",
    "    const factory = __factories[id];",
    "    if (!factory) {",
    '      throw new Error("Unknown browser core module: " + id);',
    "    }",
    "    const exportsObj = {};",
    "    __cache[id] = exportsObj;",
    "    factory((spec) => __load(__resolveId(id, spec)), exportsObj);",
    "    return exportsObj;",
    "  }",
  ];

  for (const mod of BROWSER_CORE_MODULES) {
    const raw = readFileSync(resolve(distDir, mod.distRel), "utf8");
    const body = transformCompiledEsmToFactoryBody(mod.id, raw);
    const normalizedId = posix.normalize(mod.id);
    lines.push(
      `  __factories[${JSON.stringify(normalizedId)}] = function (__req, __exp) {`
    );
    lines.push(body);
    lines.push("  };");
  }

  lines.push('  return __load("browser/index.js");');
  lines.push("})();");
  lines.push("");
  lines.push(
    "export const BrowserSimulatedProvider = __UAO_CORE_BUNDLE.BrowserSimulatedProvider;"
  );
  lines.push(
    "export const BrowserWorkspaceEngine = __UAO_CORE_BUNDLE.BrowserWorkspaceEngine;"
  );
  lines.push(
    "export const EXAMPLE_DIRECTED_ROUTES = __UAO_CORE_BUNDLE.EXAMPLE_DIRECTED_ROUTES;"
  );
  lines.push("");

  const out = normalizeLineEndings(lines.join("\n"));
  assertSafePublicBundle(out, "uao-browser-core.js");
  return out;
}

export function assertSafePublicBundle(source, label) {
  for (const check of FORBIDDEN_BUNDLE_PATTERNS) {
    if (check.pattern.test(source)) {
      throw new Error(
        `Public web bundle safety check failed (${label}): detected ${check.label}.`
      );
    }
  }
}

function stripModuleSyntax(source) {
  let out = normalizeLineEndings(source).replace(
    /^\s*import\s+[\s\S]*?\s+from\s+["']\.\/[^"']+["'];?\s*$/gm,
    ""
  );
  out = out.replace(/^export\s+(?=(?:async\s+function|const|let|var|function|class)\b)/gm, "");
  return out.trim();
}

export function assembleDemoAssets({ modules, css, dashboardHtml }) {
  const chunks = [
    "// Generated from dashboard/src/ by dashboard/scripts/build-demo.mjs.",
    "// Do not edit directly; update dashboard/src/ and re-run the generator.",
    "(function () {",
    '  "use strict";',
  ];

  for (const { filename, source } of modules) {
    const body = stripModuleSyntax(source);
    chunks.push(`\n  // --- ${filename} ---\n`);
    chunks.push(body);
  }

  chunks.push("\n})();\n");

  const bundleJs = chunks.join("\n");
  const normalizedCss = normalizeLineEndings(css);
  const normalizedDashboardHtml = normalizeLineEndings(dashboardHtml);

  const demoHtml = normalizedDashboardHtml
    .replace('href="./styles/dashboard.css"', 'href="./dashboard.css"')
    .replace(
      '<script type="module" src="./src/main.js"></script>',
      '<script defer src="./demo-bundle.js"></script>'
    );

  return { bundleJs, css: normalizedCss, demoHtml };
}

export function buildDemoAssets() {
  const browserCoreSource = buildBrowserCoreModuleSource();
  const modules = MODULE_ORDER.map((filename) => ({
    filename,
    source:
      filename === "uao-browser-core.js"
        ? browserCoreSource
        : readFileSync(resolve(dashboardDir, "src", filename), "utf8"),
  }));
  const css = readFileSync(
    resolve(dashboardDir, "styles", "dashboard.css"),
    "utf8"
  );
  const dashboardHtml = readFileSync(
    resolve(dashboardDir, "index.html"),
    "utf8"
  );

  const assets = assembleDemoAssets({ modules, css, dashboardHtml });
  assertSafePublicBundle(assets.bundleJs, "demo/demo-bundle.js");
  return { ...assets, browserCoreSource };
}

const isMain =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const { bundleJs, css, demoHtml, browserCoreSource } = buildDemoAssets();
  mkdirSync(demoDir, { recursive: true });
  writeFileSync(
    resolve(dashboardDir, "src", "uao-browser-core.js"),
    browserCoreSource,
    "utf8"
  );
  writeFileSync(resolve(demoDir, "demo-bundle.js"), bundleJs, "utf8");
  writeFileSync(resolve(demoDir, "dashboard.css"), css, "utf8");
  writeFileSync(resolve(demoDir, "index.html"), demoHtml, "utf8");
  console.log(
    "Built dashboard/src/uao-browser-core.js, demo/index.html, demo/dashboard.css, and demo/demo-bundle.js"
  );
}
