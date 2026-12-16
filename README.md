# Universal Agent Orchestrator

Plataforma universal de orquestación multiagente, independiente del proveedor y con un objetivo de coste inicial cero.

> **Estado:** Fase 0.1 — Fundación completada. El proyecto todavía no ejecuta tareas reales ni integra proveedores externos.

## Visión

Coordinar agentes de distintos ecosistemas —OpenCode, Codex, Antigravity, FreeLLMAPI y otros proveedores autorizados— bajo una misma capa de orquestación.

La plataforma evolucionará hacia:

- Orquestadores intercambiables.
- Trabajadores gratuitos y premium.
- Delegación opcional entre agentes.
- Motor de tareas y adaptadores de proveedores.
- Sistema de permisos y memoria persistente.
- Servidor MCP y métricas de consumo.
- Dashboard visual con agentes, nodos y eventos en tiempo real.

La arquitectura completa y las fases previstas están en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) y [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Estado actual (Fase 0.1)

Incluido:

- TypeScript estricto sobre Node.js con módulos ESM.
- Contratos fundamentales: `Task`, `Agent`, `Provider`, `TaskResult` y `Event`.
- Scripts de desarrollo, compilación, verificación de tipos y pruebas.
- Pruebas con el runner nativo `node:test`.
- Documentación de arquitectura, roadmap y decisiones.
- Cero dependencias de runtime.

No incluido todavía:

- Motor de tareas ni orquestador ejecutable.
- Integraciones con proveedores.
- Dashboard, MCP, memoria, permisos o métricas.
- Publicación o licencia definitiva.

## Requisitos

- Node.js >= 22.0.0 (probado con 26.15.0).
- npm >= 10 (probado con 11.21.3).
- Linux, macOS o Windows. Los scripts usan npm y Node, sin comandos específicos de shell.

## Puesta en marcha

```bash
npm ci        # instalación reproducible (usa package-lock.json)
npm run build # compila a dist/
npm test      # compila las pruebas y las ejecuta
```

Para desarrollo:

```bash
npm run dev       # recompilación en modo watch
npm run typecheck # verificación de tipos sin emitir
```

## Scripts

| Script | Función |
|---|---|
| `npm run dev` | Compilación incremental en modo watch. |
| `npm run build` | Compila `src/` a `dist/` con declaraciones. |
| `npm run typecheck` | Verifica tipos de `src/` y `tests/` sin emitir. |
| `npm test` | Compila `src/` y `tests/` a `dist-test/` y ejecuta `node --test`. |

## Estructura

```text
UniversalAgentOrchestrator/
├── src/
│   ├── contracts/          # Contratos type-only (sin lógica)
│   │   ├── agent.ts
│   │   ├── common.ts
│   │   ├── event.ts
│   │   ├── provider.ts
│   │   ├── task-result.ts
│   │   ├── task.ts
│   │   └── index.ts
│   └── index.ts            # Punto de entrada público
├── tests/                  # Pruebas de estructura y contratos
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DECISIONS.md
│   └── ROADMAP.md
├── AGENTS.md               # Instrucciones canónicas para agentes
├── package.json
├── tsconfig.json
└── tsconfig.test.json
```

## Contratos

| Contrato | Propósito |
|---|---|
| `Task` | Unidad de trabajo con estado, prioridad y jerarquía opcional. |
| `Agent` | Agente registrado, ligado a un proveedor, con rol y nivel de coste. |
| `Provider` | Interfaz que deben implementar los adaptadores de proveedor. |
| `TaskResult` | Resultado normalizado de una ejecución. |
| `Event` | Evento inmutable del dominio para métricas y dashboard. |

Todos los contratos son tipos puros: describen datos y límites, no implementan comportamiento. Las reglas de evolución están en [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Principios

- **Agnóstico de proveedor:** el núcleo no conoce APIs ni CLIs concretas.
- **Dependencias mínimas:** cero dependencias de runtime; solo herramientas de desarrollo imprescindibles.
- **Contratos antes que implementación:** primero se estabilizan las fronteras, luego se implementa.
- **Seguridad explícita:** permisos y secretos se tratarán como ciudadanos de primera clase.
- **Portabilidad:** Linux y Windows desde el diseño, sin depender de shell scripts.

## Documentación

- [`AGENTS.md`](AGENTS.md): instrucciones canónicas para agentes que trabajen en el repositorio.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): arquitectura actual y prevista.
- [`docs/ROADMAP.md`](docs/ROADMAP.md): fases y criterios de salida.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): registro de decisiones técnicas.

## Licencia

Pendiente de decisión. El paquete permanece marcado como `private` y `UNLICENSED` hasta que se acuerde una licencia.
