# Universal Agent Orchestrator (UAO)

**Más calidad de desarrollo por token consumido, no más agentes haciendo ruido en paralelo.**

Universal Agent Orchestrator es una capa de orquestación open source y agnóstica de proveedor para coordinar ejecutores de desarrollo (como Codex y Antigravity CLI) con permisos explícitos, contexto compartido y control real del trabajo redundante.

> **Estado actual:** Fase 0.5-A completada en rama `feature/context-sharing` (compatibilidad nativa en Windows con generación LF determinista para `demo/`, planificación registrada de **UAO Remote Control** e infraestructura de contexto compartido versionado y autorizado; `build`, `typecheck`, **141 pruebas del núcleo** en 35 suites y **17 pruebas del dashboard** en 6 suites en verde). Fase 0.5-B (detección de trabajo redundante y métricas reales) pendiente de autorización explícita.
> **Meta actual:** MVP open source con demo web pública para **Hack Club Clanker** antes del **31 de diciembre de 2026** (presupuesto adicional: 0 €).

---

## Por qué existe UAO

Lanzar muchos agentes a la vez suele multiplicar el gasto de tokens, repetir lecturas del mismo repositorio y diluir el control sobre qué puede tocar cada agente.

UAO parte de la idea opuesta:

- **Un ejecutor por defecto; delegación solo si suma.** Si una tarea se resuelve mejor en un solo hilo, no se fragmenta.
- **Ejecutores intercambiables.** El núcleo habla contra un contrato `Provider`; cambiar entre Codex, Antigravity CLI o un mock offline no cambia la lógica de orquestación.
- **Permisos deterministas, sin LLM de por medio.** Toda acción mutante, lectura, suscripción a eventos y consulta de auditoría pasa por reglas `allow`/`deny` con denegación por defecto y registro en auditoría acotada.
- **Contexto compartido (Fase 0.5-A) y detección de redundancia (Fase 0.5-B pendiente).** Compartir contratos, hallazgos y decisiones versionadas entre agentes autorizados por ámbito, preparando la detección de trabajo repetido antes de gastar más tokens.

---

## Qué funciona hoy vs. qué viene en el MVP

### Implementado y probado hoy (hasta Fase 0.5-A)

- **Contratos type-only estrictos** en TypeScript (`Task`, `Agent`, `Provider`, `TaskResult`, `Event`, permisos `Subject`, `Action`, `Resource`, `Effect`, `Policy`, `PermissionDecision`, auditoría `PermissionAuditEntry`/`PermissionAuditSnapshot` y contexto compartido `ContextKind`, `ContextContent`, `ContextReference`, `ContextProvenance`, `ContextRecord`, `TaskContextReferenceStatus`).
- **Motor determinista de permisos (`PermissionEngine`):** deny-by-default, precedencia de `deny` sobre `allow`, especificidad de patrones, frontera de confianza validada para `Subject` y motivos verificables, sin LLM ni dependencias externas.
- **Núcleo en memoria endurecido (`TaskEngine`):** máquina de estados explícita (`pending → queued → running → succeeded | failed | cancelled`), ejecución de una tarea a la vez, timeouts configurables y cancelación cooperativa con `AbortSignal`, distinción entre finalización lógica y detención efectiva (`draining` + `recoverExecutionSlot`), separación entre permisos de operación y lectura en respuestas/errores, eventos ordenados con observadores aislados y filtrados por permiso, estabilidad ante fallos de reloj/IDs durante la ejecución, redacción centralizada de secretos y límites de tamaño para salidas y errores.
- **Infraestructura de contexto compartido (Fase 0.5-A):** almacén en memoria encapsulado (`SharedContextStore`) expuesto solo mediante vista congelada y autorizada (`engine.contextStore`), aislamiento estricto por ámbito (`scopeId`), versionado inmutable incremental con control optimista (`expectedVersion`), invalidación explícita sin pérdida de historial, referencias de tareas a versiones concretas con detección determinista de obsolescencia (`stale`), rechazo de secretos conocidos y metadatos malformados, eventos estructurales filtrados (`context.created`, `context.updated`, `context.invalidated`, `context.referenced`) y auditoría con referencias opacas.
- **Registros encapsulados y auditoría en memoria:** los registros mutables, el almacén de contexto y el registro acotado de auditoría (`allow`/`deny` minimizado con referencias opacas por instancia) son privados del motor; el exterior solo consume vistas congeladas de solo lectura autorizadas por `Subject`.
- **`MockProvider` determinista y offline:** simula éxito, fallo controlado, excepciones, latencia, cancelación cooperativa y respuestas tardías, con reloj inyectable y registro congelado de invocaciones.
- **Frontend oficial y demo pública local (`dashboard/` y `demo/`):** interfaz sin dependencias operando sobre `SimulatedDataSource` con generación determinista LF en Windows y Linux (`node dashboard/scripts/build-demo.mjs`, `.gitattributes` acotado y 17 pruebas funcionales en verde).
- **Cero dependencias de runtime**, **141 pruebas del núcleo** (`node:test`) y **17 pruebas del dashboard** verificadas en Windows nativo.

### En camino para el MVP (antes del 31 de diciembre de 2026)

| Fase | Entregable clave | Estado |
|---|---|---|
| **0.4-B** | Endurecimiento de fronteras (0.4-B1), lecturas y auditoría (0.4-B2), timeouts y estabilidad (0.4-B3), remediación post-revisión (0.4-B4 a 0.4-B6) | Completada |
| **0.5-A** | Infraestructura de contexto compartido versionado, ámbitos, permisos, eventos e integración con tareas + compatibilidad Windows | Completada |
| **0.5-B** | Detección determinista de trabajo redundante y métricas reales de tokens | Planificada |
| **0.6** | Adaptadores intercambiables para **Codex CLI** y **Antigravity CLI** + contratos de intervención humana | Planificada |
| **0.7** | **Dashboard visual interactivo** conectado al motor, bandeja local de intervención humana y **demo web pública** (coste 0 €) | Planificada (UI simulada lista) |
| **0.8 / 1.0-MVP** | Licencia open source, documentación final, lanzamiento Hack Club Clanker y planificación de **UAO Remote Control** (no bloqueante para 1.0-MVP) | Planificada |

### Post-MVP (fuera del alcance del 31/12/2026)

Persistencia en disco/SQLite, servidor MCP, scheduler concurrente avanzado, orquestador automático adaptativo y proveedores adicionales (activación de OpenCode como adaptador, FreeLLMAPI y APIs oficiales de terceros). El detalle completo está en [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## Ejemplo rápido (código funcional actual)

El núcleo actual permite registrar proveedores y agentes, definir políticas explícitas y ejecutar tareas de forma determinista sin red ni claves:

```ts
import { MockProvider, PermissionEngine, TaskEngine } from "universal-agent-orchestrator";

const permissions = new PermissionEngine({
  policies: [
    {
      id: "host-setup",
      effect: "allow",
      subjects: ["system:host"],
      actions: ["provider.register", "agent.register", "task.*"],
      resources: ["*"],
    },
    {
      id: "protect-critical-cancel",
      effect: "deny",
      subjects: ["agent:worker-1"],
      actions: ["task.cancel"],
      resources: ["task:critical-*"],
    },
  ],
});

const engine = new TaskEngine({ permissions });
const host = { id: "system:host", kind: "system" } as const;

engine.registerProvider(host, new MockProvider({
  defaultResponse: { kind: "success", output: "ok" },
}));

engine.registerAgent(host, {
  id: "worker-1",
  name: "Worker local",
  providerId: "mock",
  role: "worker",
  tier: "free",
  enabled: true,
});

const task = engine.createTask(host, { description: "Revisar contratos" });
engine.queueTask(host, task.id, "worker-1");
const result = await engine.startTask(host, task.id);
```

- El `Subject` procede siempre de una frontera de confianza, nunca del texto o metadatos de una tarea.
- No existe ningún administrador implícito: cualquier sujeto necesita una política que lo autorice.

---

## Puesta en marcha

Requisitos: **Node.js >= 22.0.0** y **npm >= 10** en Windows, Linux o macOS.

```bash
npm ci                                        # instalación reproducible
npm run build                                 # compila src/ a dist/
npm run typecheck                             # verificación estricta de tipos en src/ y tests/
npm test                                      # compila pruebas a dist-test/ y ejecuta node --test (141 pruebas)
node dashboard/scripts/build-demo.mjs         # regenera demo/ de forma determinista (LF en Windows y Linux)
node --test dashboard/tests/dashboard.test.js # ejecuta la suite del dashboard y sincronización de demo (17 pruebas)
```

Para compilar en modo watch durante el desarrollo:

```bash
npm run dev
```

---

## Estructura del repositorio

```text
universal-agent-orchestrator/
├── src/
│   ├── contracts/   # Tipos puros (Task, Agent, Provider, Event, Permission, Context)
│   ├── core/        # TaskEngine, PermissionEngine, contexto compartido, auditoría acotada, redacción y vistas
│   ├── adapters/    # MockProvider offline (Codex y Antigravity CLI en Fase 0.6)
│   └── index.ts     # Punto de entrada público
├── tests/           # Suite de 141 pruebas del núcleo con node:test
├── dashboard/       # Frontend oficial reutilizable (simulación local, 17 pruebas)
├── demo/            # Demo pública autónoma generada en LF (file:// y GitHub Pages)
├── tools/
│   └── dev-runner/  # Herramienta interna temporalmente aparcada (fuera del núcleo)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DASHBOARD.md
│   ├── ROADMAP.md
│   └── DECISIONS.md
├── .gitattributes   # Política LF explícita para dashboard/ y demo/
├── AGENTS.md        # Reglas canónicas y metodología permanente
└── package.json
```

---

## Documentación

- [`docs/ROADMAP.md`](docs/ROADMAP.md): hoja de ruta completa, separación MVP vs. Post-MVP y criterios de salida.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): arquitectura actual, contratos y diseño previsto.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): registro de decisiones técnicas (ADR-001 a ADR-028).
- [`AGENTS.md`](AGENTS.md): reglas de alcance, seguridad y metodología permanente.

## Licencia

Pendiente de decisión antes del lanzamiento open source del MVP (ver ADR-007 en [`docs/DECISIONS.md`](docs/DECISIONS.md)). El paquete permanece marcado como `private` y `UNLICENSED` hasta que se acuerde la licencia definitiva.
