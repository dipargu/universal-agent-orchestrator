# Decisiones técnicas (ADR)

Registro breve de decisiones arquitectónicas. Formato inspirado en ADR.

Estados: `propuesta`, `aceptada`, `reemplazada`.

## ADR-001 — TypeScript estricto sobre Node.js con ESM

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** se necesita una base tipada, portable y con bajo consumo de recursos para un proyecto de presupuesto cero.

**Decisión:** usar Node.js >= 22, TypeScript en modo `strict` con comprobaciones adicionales (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `isolatedModules`), módulos ESM (`"type": "module"`, `module`/`moduleResolution: NodeNext`) y target ES2022.

**Consecuencias:**

- Tipado fuerte en contratos y pruebas.
- ESM exige extensiones `.js` en imports relativos.
- Sin CommonJS; los consumidores deberán usar ESM o un bundler.
- Mayor seguridad, a cambio de algo más de disciplina en imports.

## ADR-002 — Cero dependencias de runtime y `node:test`

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** la fundación no necesita runtime externo y el presupuesto es cero.

**Decisión:** no declarar dependencias de runtime. Usar `node:test` y `node:assert/strict` para pruebas. Las únicas dependencias de desarrollo son `typescript` y `@types/node`.

**Consecuencias:**

- Menos superficie de ataque y mantenimiento.
- Pruebas integradas en Node, sin Jest/Vitest.
- Si una fase futura necesita una dependencia, requerirá autorización y registro en este documento.

## ADR-003 — Monolito modular con contratos type-only

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** el producto es amplio, pero la fase inicial debe ser simple.

**Decisión:** comenzar como monolito modular. Los contratos viven en `src/contracts/` y son tipos puros sin lógica. El núcleo, adaptadores e interfaces se añadirán en carpetas separadas cuando exista una fase autorizada.

**Consecuencias:**

- Fácil de ejecutar y depurar en 2 vCPU / 8 GB.
- Sin sobrecarga de microservicios prematuros.
- La separación interna permitirá extraer módulos si hiciera falta.

## ADR-004 — Adaptadores de proveedor detrás de una interfaz única

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** OpenCode, Codex, Antigravity, FreeLLMAPI y futuros proveedores tienen APIs y CLIs distintas.

**Decisión:** todo proveedor implementa `Provider.execute(task, agent): Promise<TaskResult>`. El núcleo solo consume esa interfaz y no importa SDKs ni CLIs de proveedores.

**Consecuencias:**

- Proveedores intercambiables y testeables con dobles.
- Los detalles de autenticación y cuota quedan encapsulados.
- La interfaz podrá ampliarse (cancelación, streaming, salud) con decisiones posteriores.

## ADR-005 — Identificadores string y timestamps ISO 8601

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** se necesitan identificadores y fechas simples, serializables y compatibles con JSON.

**Decisión:** usar alias de tipo sobre `string` para IDs y `IsoTimestamp` (ISO 8601 UTC, por ejemplo `2026-12-16T10:00:00.000Z`). No introducir tipos branded ni UUIDs obligatorios en esta fase.

**Consecuencias:**

- Contratos legibles y fáciles de serializar.
- La generación y validación de IDs queda en el núcleo.
- Si se requiere rigor adicional, se podrán añadir tipos branded sin romper JSON.

## ADR-006 — Compilación de pruebas separada del artefacto de producción

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** el build de producción no debe incluir pruebas.

**Decisión:** `tsconfig.json` compila solo `src/` a `dist/`. `tsconfig.test.json` compila `src/` y `tests/` a `dist-test/`, que está ignorado por Git.

**Consecuencias:**

- `dist/` contiene solo el paquete publicable.
- Las pruebas se ejecutan con Node sobre JavaScript compilado, sin transpiladores adicionales.
- Dos configuraciones pequeñas y explícitas.

## ADR-007 — Licencia y publicación pendientes

- **Fecha:** 2026-12-16
- **Estado:** propuesta

**Contexto:** el proyecto aspira a ser open source, pero no hay licencia ni gobernanza acordadas.

**Decisión:** mantener `private: true` y `license: UNLICENSED` hasta que se elija licencia. No publicar en npm.

**Consecuencias:**

- Se evita una publicación accidental con términos ambiguos.
- La decisión de licencia se tratará antes de la Fase 1.0.
