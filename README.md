# Universal Agent Orchestrator

Plataforma universal de orquestación multiagente, independiente del proveedor y con un objetivo de coste inicial cero.

> **Estado:** Fase 0.4-A — contratos y motor determinista de permisos (PA-1) y enforcement con encapsulación de registros (PA-2) implementados. El proyecto todavía no integra proveedores reales ni persiste datos. La validación manual de `build`, `typecheck` y pruebas está pendiente.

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

## Estado actual (Fase 0.4-A)

Incluido:

- TypeScript estricto sobre Node.js con módulos ESM.
- Contratos fundamentales: `Task`, `Agent`, `Provider`, `TaskResult` y `Event`.
- Contratos de permisos: `Subject`, `Action`, `Resource`, `Effect`, `Policy` y `PermissionDecision`.
- Motor determinista de permisos con denegación por defecto, precedencia de `deny` sobre `allow`, especificidad, validación y motivos verificables, sin LLM ni dependencias externas.
- Registros en memoria para tareas, agentes y proveedores, encapsulados como internos del motor y expuestos mediante vistas de solo lectura.
- Máquina de estados explícita y validada para tareas.
- `TaskEngine` con ejecución de una tarea simultánea por instancia, cancelación cooperativa mediante `AbortSignal`, eventos de ciclo de vida y una frontera central de autorización antes de cada operación pública mutante.
- `MockProvider` reutilizable, determinista, configurable y completamente offline: éxito, fallo controlado, excepciones simuladas, retrasos, cancelación cooperativa, escenario que ignora la cancelación y respuestas tardías.
- Registro inmutable de invocaciones del `MockProvider` para pruebas.
- Protección frente a mutaciones externas, vistas sin métodos mutantes y aislamiento de errores en observadores.
- Pruebas con el runner nativo `node:test` para contratos, permisos, enforcement, registros, estados, motor, eventos y `MockProvider`.
- Documentación de arquitectura, roadmap y decisiones.
- Cero dependencias de runtime.

No incluido todavía:

- PA-3 a PA-6 de la propuesta de seguridad: auditoría persistente, autorización de lecturas y otras ampliaciones no autorizadas.
- Persistencia en disco o SQLite, scheduler avanzado y cola persistente.
- Orquestador automático o selección inteligente de proveedores/modelos.
- Adaptadores de proveedores reales y FreeLLMAPI; el primer adaptador real requiere autorización expresa.
- Bus de eventos general (se ampliará en fases posteriores).
- Dashboard, MCP, memoria o métricas.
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
│   │   ├── permission.ts
│   │   ├── provider.ts
│   │   ├── task-result.ts
│   │   ├── task.ts
│   │   └── index.ts
│   ├── core/               # Núcleo en memoria
│   │   ├── agent-registry.ts
│   │   ├── errors.ts
│   │   ├── immutable.ts
│   │   ├── permission-engine.ts
│   │   ├── provider-registry.ts
│   │   ├── registry-views.ts
│   │   ├── runtime.ts
│   │   ├── task-engine.ts
│   │   ├── task-registry.ts
│   │   ├── task-state-machine.ts
│   │   └── index.ts
│   ├── adapters/           # Adaptadores offline
│   │   ├── mock-provider.ts
│   │   └── index.ts
│   └── index.ts            # Punto de entrada público
├── tests/                  # Pruebas de contratos, permisos, enforcement, registros, estados, motor, eventos y MockProvider
│   └── support/            # Ayudas de prueba para sujetos y host de confianza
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
| `Task` | Unidad de trabajo con estado (`pending`, `queued`, `running`, `succeeded`, `failed`, `cancelled`), prioridad y jerarquía opcional. |
| `Agent` | Agente registrado, ligado a un proveedor, con rol y nivel de coste. |
| `Provider` | Interfaz que deben implementar los adaptadores; `execute(task, agent, options?)` recibe `AbortSignal` opcional. |
| `TaskResult` | Resultado normalizado de una ejecución. |
| `Event` | Evento inmutable del dominio para métricas y dashboard; incluye `task.queued`. |
| `Subject` | Identidad del solicitante (`id`, `kind`, `agentId?`, `taskId?`) procedente de una frontera de confianza. |
| `Action` | Acción validada, por ejemplo `task.create`, `task.start`, `agent.register`. |
| `Resource` | Recurso protegido (`type` e `id`). |
| `Effect` | `"allow"` o `"deny"`. |
| `Policy` | Regla con `id`, `effect`, patrones `subjects`, `actions` y `resources`, y descripción opcional. |
| `PermissionDecision` | Resultado congelado con `allowed`, `effect`, `reasonCode`, `reason`, `policyId?`, sujeto, acción, recurso y `evaluatedAt`. |

Todos los contratos son tipos puros: describen datos y límites, no implementan comportamiento. Las reglas de evolución están en [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Núcleo en memoria

`TaskEngine` ejecuta tareas con dobles de proveedor locales y deterministas. Todas las operaciones públicas mutantes exigen un `Subject` explícito y pasan por la frontera central de autorización:

- `registerProvider(subject, provider)` y `registerAgent(subject, agent)` autorizan `provider.register` / `agent.register`.
- `createTask(subject, request)` crea la tarea en `pending`.
- `queueTask(subject, taskId, agentId)` valida agente y proveedor, asigna el agente y pasa a `queued`.
- `startTask(subject, taskId)` ejecuta como máximo una tarea simultánea por motor y devuelve el `TaskResult` normalizado.
- `cancelTask(subject, taskId)` cancela antes o durante la ejecución; si el proveedor ignora el `AbortSignal`, el turno sigue ocupado hasta que su promesa termine.
- Las transiciones inválidas, estados terminales, referencias inexistentes y permisos denegados se rechazan sin mutar estado ni emitir eventos.
- Los eventos se emiten en orden por tarea y los errores de los observadores quedan aislados.
- `taskRegistry`, `agentRegistry` y `providerRegistry` son vistas congeladas de solo lectura; los registros mutables son internos del motor.

Los detalles de concurrencia, cancelación, permisos y límites están en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) y [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Permisos y enforcement

`PermissionEngine` evalúa solicitudes de forma síncrona y determinista, sin LLM ni dependencias externas:

1. Si alguna política `deny` coincide, deniega (`explicit-deny`).
2. Si no hay `deny` y alguna `allow` coincide, permite (`explicit-allow`).
3. Si ninguna política coincide, deniega (`default-deny`).

Entre políticas del mismo efecto prevalece la más específica y, en empate, el `id` lexicográficamente menor. Los patrones admiten `*`.

```ts
import { PermissionEngine, TaskEngine } from "universal-agent-orchestrator";

const permissions = new PermissionEngine({
  policies: [
    {
      id: "host-register",
      effect: "allow",
      subjects: ["system:host"],
      actions: ["agent.register", "provider.register"],
      resources: ["*"],
    },
    {
      id: "worker-tasks",
      effect: "allow",
      subjects: ["agent:worker-1"],
      actions: ["task.*"],
      resources: ["task:*"],
    },
    {
      id: "deny-protected-cancel",
      effect: "deny",
      subjects: ["agent:worker-1"],
      actions: ["task.cancel"],
      resources: ["task:protected-*"],
    },
  ],
});

const engine = new TaskEngine({ permissions });
const host = { id: "system:host", kind: "system" } as const;
engine.registerProvider(host, provider);
engine.registerAgent(host, agent);
const task = engine.createTask(host, { description: "Trabajo" });
```

- El `Subject` debe venir de una frontera de confianza; nunca se deriva de `Task.description` o `Task.metadata`.
- No existe un actor administrador implícito: todo sujeto, incluido uno llamado `admin`, necesita una política que lo autorice.
- Los registros mutables no se exportan; `TaskEngine` expone vistas de solo lectura y protege las transiciones.
- Las lecturas (`getTask`, `getResult` y vistas) siguen sin autorización en esta subfase; es una deuda documentada.

## MockProvider

`MockProvider` implementa el contrato `Provider` sin red, créditos ni dependencias externas:

```ts
import { MockProvider } from "universal-agent-orchestrator";

const provider = new MockProvider({
  responses: [
    { kind: "success", output: "resultado", delayMs: 10 },
    { kind: "failure", code: "rate_limited", message: "Cuota", retryable: true },
    { kind: "exception", message: "fallo simulado" },
  ],
  defaultResponse: { kind: "success" },
});
```

- Las respuestas (`responses`) se consumen en orden y después se usa `defaultResponse`; sin configuración devuelve un éxito con salida `mock:<taskId>:<agentId>`.
- `delayMs` simula latencia; `respectAbort: false` ignora la cancelación para probar respuestas tardías.
- Por defecto respeta `AbortSignal` y devuelve un `TaskResult` cancelado.
- `clock` es inyectable para timestamps deterministas y `invocations` expone un registro congelado de llamadas para pruebas.
- Puede registrarse en `ProviderRegistry` y usarse con `TaskEngine` como cualquier otro proveedor.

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
