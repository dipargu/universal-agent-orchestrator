<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/uao-logo.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/uao-logo-on-light.svg" />
    <img src="docs/assets/uao-logo-on-light.svg" alt="Logo de Universal Agent Orchestrator (UAO)" width="52" height="52" align="absmiddle" />
  </picture>
  &nbsp;Universal Agent Orchestrator (UAO)
</h1>

<p>
  <!-- Insignias tras publicación (descomentar cuando el repositorio sea público, GitHub Pages esté verificado y CI haya ejecutado en main):
  <a href="https://dipargu.github.io/universal-agent-orchestrator/"><img src="https://img.shields.io/badge/demo-Web%20Edition-2563eb?style=flat&labelColor=1e293b" alt="Demo en vivo" /></a>
  <a href="https://github.com/dipargu/universal-agent-orchestrator/actions/workflows/ci.yml"><img src="https://github.com/dipargu/universal-agent-orchestrator/actions/workflows/ci.yml/badge.svg" alt="Pruebas CI" /></a>
  -->
  <a href="https://www.typescriptlang.org/docs/"><img src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat&labelColor=1e293b" alt="TypeScript" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-%3E%3D22.0.0-0f766e?style=flat&labelColor=1e293b" alt="Node.js >= 22.0.0" /></a>
  <a href="./package.json"><img src="https://img.shields.io/badge/runtime%20deps-0-0f766e?style=flat&labelColor=1e293b" alt="Dependencias de runtime: 0" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-475569?style=flat&labelColor=1e293b" alt="Licencia: Apache-2.0" /></a>
</p>

<p><strong>Orquesta agentes de IA con contexto compartido, permisos explícitos y control determinista.</strong></p>

<p>
  <a href="#inicio-rápido">Demo web e inicio rápido</a> ·
  <a href="#documentación">Documentación</a> ·
  <a href="./DEVELOPMENT.md">Desarrollo</a> ·
  <a href="./SECURITY.md">Seguridad</a> ·
  <a href="./README.md">English</a> | <strong>Español</strong>
</p>

</div>

<p align="center">
  <a href="docs/assets/uao-workspace-preview.png">
    <img src="docs/assets/uao-workspace-preview.png" alt="Espacio de trabajo de grafo en la Edición Web Pública de UAO con conexiones dirigidas, paneles acoplables e inspector" width="900" />
  </a>
  <br />
  <sub><em>Edición Web Pública (<code>demo/</code>) ejecutando el núcleo real de UAO en el navegador con rutas dirigidas entre agentes, paneles acoplables e inspector. Haz clic para ver a resolución completa.</em></sub>
</p>

## Qué es UAO

**Universal Agent Orchestrator (UAO)** es un núcleo de orquestación agnóstico de proveedor escrito en TypeScript estricto con **cero dependencias de runtime**. Su foco es **maximizar la calidad de desarrollo por token consumido**, en lugar de lanzar enjambres paralelos de agentes sin control.

UAO ejecuta el mismo motor en memoria en dos entornos estrictamente separados:

- **Edición Web Pública (`demo/`):** Paquete estático en navegador que ejecuta el núcleo real de UAO (`TaskEngine`, `PermissionEngine`, `SharedContextStore`, `EfficiencyEngine`, `TelemetryLog` y `PermissionAuditLog` con HMAC-SHA256) sobre un simulador determinista sin red (`BrowserSimulatedProvider`), sin backend, sin peticiones externas y sin claves API.
- **Control Center local (`src/control-center/`):** Servidor Node.js local monousuario en loopback (`127.0.0.1` / `::1`) con controles de frontera web Bearer + CSRF generados por el host (sin aislamiento frente a otros procesos locales del mismo equipo), respaldado por `MockProvider` con ejecución real deshabilitada por defecto y adaptadores experimentales del host estrictamente opt-in.

> **Fronteras honestas:** La máquina de estados, los permisos deny-by-default, la auditoría HMAC-SHA256, el contexto compartido versionado, la detección de obsolescencia y las duraciones medidas son reales. La inferencia por defecto (`BrowserSimulatedProvider` / `MockProvider`) es simulada de forma determinista sin red, y los tokens, costes, cuotas y ahorros reales no medidos permanecen explícitamente en `Unknown`. En el navegador, `PermissionEngine` es un modelo funcional de sesión a nivel de aplicación y no una frontera de seguridad del host. El Control Center local asume un entorno local monousuario (sin aislamiento frente a otros procesos locales) y mantiene la ejecución real deshabilitada por defecto (ver [SECURITY.md](SECURITY.md)).

## Capacidades principales

- **Ciclo de vida determinista de tareas (`TaskEngine`):** Máquina de estados explícita (`pending → queued → running → succeeded | failed | cancelled`), concurrencia de una tarea a la vez (`single-flight`), timeouts configurables, cancelación cooperativa (`AbortSignal`) y recuperación segura.
- **Frontera de permisos sin LLM (`PermissionEngine` + `PermissionAuditLog`):** Autorización síncrona deny-by-default con precedencia de `deny`, validación de `Subject` de confianza, rutas dirigidas entre agentes y auditoría FIFO acotada con referencias opacas HMAC-SHA256 por instancia.
- **Contexto compartido versionado (`SharedContextStore`):** Entradas por ámbito (`v1 → v2`), concurrencia optimista (`expectedVersion`), invalidación explícita, rechazo de patrones conocidos de secretos y detección automática de `Outdated context` (`stale`) en tareas vinculadas.
- **Detección consultiva de redundancia (`EfficiencyEngine`):** Señala tareas duplicadas de solo lectura (`pure_query`) sobre contexto vigente como **Reuse recommended** (`applied: 0`) sin omitir tareas automáticamente ni inventar ahorros de tokens o dinero.
- **Espacio web interactivo y adaptadores experimentales:** Lienzo de grafo extensible (`L → R` / `T → B`), paneles acoplables, **Interactive value demo** en 5 etapas, exportación/importación local (`uao-workspace` v1), además de `AcpProvider` y el puente aislado WSL2 exclusivamente en el host (excluidos de `demo/`).

## Inicio rápido

Requiere **Node.js `>= 22.0.0`** y **npm `>= 10.0.0`**.

```bash
git clone https://github.com/dipargu/universal-agent-orchestrator.git
cd universal-agent-orchestrator
npm ci
npm run build
npm test
npm run control-center
```

- **Edición Web Pública sin instalación:** Abre `demo/index.html` directamente en cualquier navegador moderno (`file://`) o sirve `demo/` mediante HTTP local. URL prevista en GitHub Pages (se activa tras publicación autorizada): `https://dipargu.github.io/universal-agent-orchestrator/`.
- **Configuración avanzada:** Consulta [DEVELOPMENT.md](DEVELOPMENT.md) para regeneración determinista de `demo/`, pruebas de integridad en Chromium, uso programático en TypeScript y configuración experimental de ACP / WSL2.

## Documentación

| Documento | Finalidad |
| --- | --- |
| [README.md](README.md) | Main documentation in English |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Compilación, empaquetado de `demo/`, pruebas en Chromium, API programática y ACP/WSL2 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Reporte de errores, propuestas, adaptadores de proveedor y verificación obligatoria |
| [SECURITY.md](SECURITY.md) | Fronteras de confianza, límites Web vs. host y reporte privado de vulnerabilidades |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | Normas de participación en la comunidad |
| [CHANGELOG.md](CHANGELOG.md) | Historial de versiones |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | Auditoría de dependencias y licencias de terceros |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Contratos del núcleo, invariantes y formato `uao-workspace` v1 |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Registro de decisiones arquitectónicas (`ADR-001` – `ADR-050`) |
| [docs/PUBLISHING.md](docs/PUBLISHING.md) | Activación de GitHub Pages, lista de publicación y plan de remediación de privacidad |

## Licencia

Distribuido bajo la [Licencia Apache, Versión 2.0](LICENSE). Consulta [NOTICE](NOTICE) y [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) para la atribución y la auditoría de dependencias.
