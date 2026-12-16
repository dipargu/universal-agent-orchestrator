import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));

const requiredFiles = [
  "package.json",
  "tsconfig.json",
  "tsconfig.test.json",
  "README.md",
  "AGENTS.md",
  ".gitignore",
  "docs/ARCHITECTURE.md",
  "docs/ROADMAP.md",
  "docs/DECISIONS.md",
  "src/index.ts",
  "src/contracts/common.ts",
  "src/contracts/task.ts",
  "src/contracts/agent.ts",
  "src/contracts/provider.ts",
  "src/contracts/task-result.ts",
  "src/contracts/event.ts",
  "src/contracts/permission.ts",
  "src/core/permission-engine.ts",
  "src/core/permission-audit-log.ts",
  "src/core/registry-views.ts",
  "src/core/sanitization.ts",
  "tests/contracts.test.ts",
  "tests/permissions.test.ts",
  "tests/permission-enforcement.test.ts",
  "tests/read-authorization-audit.test.ts",
  "tests/timeouts-stability.test.ts",
  "tests/support/permissions.ts",
  "tests/support/test-engine.ts",
];

describe("estructura inicial del proyecto", () => {
  it("contiene los archivos requeridos por la Fase 0.1", async () => {
    for (const relativePath of requiredFiles) {
      const info = await stat(join(projectRoot, relativePath)).catch(() => null);
      assert.ok(info?.isFile(), `Falta el archivo requerido: ${relativePath}`);
    }
  });

  it("package.json declara ESM, scripts y cero dependencias de runtime", async () => {
    const raw = await readFile(join(projectRoot, "package.json"), "utf8");
    const pkg = JSON.parse(raw) as {
      type?: string;
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };

    assert.equal(pkg.type, "module");
    for (const script of ["dev", "build", "typecheck", "test"]) {
      assert.equal(typeof pkg.scripts?.[script], "string", `Falta el script ${script}`);
    }
    assert.ok(
      pkg.scripts?.["test"]?.includes("*.test.js"),
      "El script test debe limitar el descubrimiento a archivos *.test.js",
    );
    assert.deepEqual(
      pkg.dependencies ?? {},
      {},
      "No debe haber dependencias de runtime en la Fase 0.1",
    );
    assert.ok(pkg.devDependencies?.typescript, "typescript debe estar en devDependencies");
    assert.ok(pkg.devDependencies?.["@types/node"], "@types/node debe estar en devDependencies");
  });

  it("tsconfig.json activa TypeScript estricto", async () => {
    const raw = await readFile(join(projectRoot, "tsconfig.json"), "utf8");
    const config = JSON.parse(raw) as { compilerOptions?: { strict?: boolean } };

    assert.equal(config.compilerOptions?.strict, true);
  });
});
