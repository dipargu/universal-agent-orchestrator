# Universal Agent Orchestrator (UAO)

**Más calidad de desarrollo por token consumido, no más agentes haciendo ruido en paralelo.**

Universal Agent Orchestrator es una capa de orquestación open source y agnóstica de proveedor para coordinar ejecutores de desarrollo (como Codex y Antigravity CLI) con permisos explícitos, contexto compartido y control real del trabajo redundante.

> **Estado actual:** Fase 0.4-B completada (endurecimiento de fronteras 0.4-B1, lecturas y auditoría 0.4-B2, timeouts con recuperación segura y redacción centralizada 0.4-B3, y remediación post-revisión de Codex 0.4-B4 a 0.4-B6; `build`, `typecheck` y 129 pruebas en verde).  
> **Meta actual:** MVP open source con demo web pública para **Hack Club Clanker** antes del **31 de diciembre de 2026** (presupuesto adicional: 0 €).

---

## Por qué existe UAO

Lanzar muchos agentes a la vez suele multiplicar el gasto de tokens, repetir lecturas del mismo repositorio y diluir el control sobre qué puede tocar cada agente.

UAO parte de la idea opuesta:

- **Un ejecutor por defecto; delegación solo si suma.** Si una tarea se resuelve mejor en un solo hilo, no se fragmenta.
- **Ejecutores intercambiables.** El núcleo habla contra un contrato `Provider`; cambiar entre Codex, Antigravity CLI o un mock offline no cambia la lógica de orquestación.
- **Permisos deterministas, sin LLM de por medio.** Toda acción mutante, lectura, suscripción a eventos y consulta de auditoría pasa por reglas `allow`/`deny` con denegación por defecto y registro en auditoría acotada.
- **Contexto compartido y menos redundancia** *(en el roadmap del MVP)*. Reutilizar hallazgos y evitar trabajo repetido antes de gastar más tokens.

---

## Qué funciona hoy vs. qué viene en el MVP

### Implementado y probado hoy (hasta Fase 0.4-B)

- **Contratos type-only estrictos** en TypeScript (`Task`, `Agent`, `Provider`, `TaskResult`, `Event`, permisos `Subject`, `Action`, `Resource`, `Effect`, `Policy`, `PermissionDecision` y auditoría `PermissionAuditEntry`, `PermissionAuditSnapshot`, `AuditActionCategory`, `AuditResourceScope`).
- **Motor determinista de permisos (`PermissionEngine`):** deny-by-default, precedencia de `deny` sobre `allow`, especificidad de patrones, frontera de confianza validada para `Subject` y motivos verificables, sin LLM ni dependencias externas.
- **Núcleo en memoria endurecido (`TaskEngine`):** máquina de estados explícita (`pending → queued → running → succeeded | failed | cancelled`), ejecución de una tarea a la vez, timeouts configurables y cancelación cooperativa con `AbortSignal`, distinción entre finalización lógica y detención efectiva (`draining` + `recoverExecutionSlot`), separación entre permisos de operación y lectura en respuestas/errores (`queueTask`, `cancelTask`, `startTask`, `getExecutionState`, `recoverExecutionSlot` y eventos), identidad consistente en autorización y registro de proveedores/agentes/tareas, eventos ordenados con observadores aislados y filtrados por permiso, estabilidad ante fallos de reloj/IDs durante la ejecución, redacción centralizada de secretos y límites de tamaño para salidas y errores.
- **Registros encapsulados y auditoría en memoria:** los registros mutables y el registro acotado de auditoría (`allow`/`deny` minimizado mediante campos y categorías seguras predefinidas, con referencias opacas por instancia para identificadores de sujeto, entidad y política) son privados del motor; el exterior solo consume vistas congeladas de solo lectura autorizadas por `Subject` (incluyendo resúmenes inmutables `ProviderSummary` sin `execute`).
- **`MockProvider` determinista y offline:** simula éxito, fallo controlado, excepciones, latencia, cancelación cooperativa y respuestas tardías, con reloj inyectable y registro congelado de invocaciones.
- **Cero dependencias de runtime** y **129 pruebas automatizadas** con `node:test`.

### En camino para el MVP (antes del 31 de diciembre de 2026)

| Fase | Entregable clave | Estado |
|---|---|---|
| **0.4-B** | Endurecimiento de fronteras (0.4-B1), lecturas y auditoría (0.4-B2), timeouts y estabilidad (0.4-B3), remediación post-revisión (0.4-B4 a 0.4-B6) | Completada |
| **0.5** | Contexto compartido entre agentes, detección de trabajo redundante y métricas reales de tokens | Planificada |
| **0.6** | Adaptadores intercambiables para **Codex CLI** y **Antigravity CLI** | Planificada |
| **0.7** | **Dashboard visual interactivo**, identidad visual ligera y **demo web pública** (coste 0 €) | Planificada |
| **0.8 / 1.0-MVP** | Licencia open source, documentación final y lanzamiento para Hack Club Clanker | Planificada |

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
npm ci            # instalación reproducible
npm run build     # compila src/ a dist/
npm run typecheck # verificación estricta de tipos en src/ y tests/
npm test          # compila pruebas a dist-test/ y ejecuta node --test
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
│   ├── contracts/   # Tipos puros (Task, Agent, Provider, Event, Permission)
│   ├── core/        # TaskEngine, PermissionEngine, auditoría acotada, redacción, máquina de estados y vistas
│   ├── adapters/    # MockProvider offline (Codex y Antigravity CLI en Fase 0.6)
│   └── index.ts     # Punto de entrada público
├── tests/           # Suite de 129 pruebas con node:test
├── tools/
│   └── dev-runner/  # Herramienta interna de desarrollo (cola de prompts, fuera del núcleo)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── ROADMAP.md
│   └── DECISIONS.md
├── AGENTS.md        # Reglas canónicas y metodología permanente
└── package.json
```

---

## Documentación

- [`docs/ROADMAP.md`](docs/ROADMAP.md): hoja de ruta completa, separación MVP vs. Post-MVP y criterios de salida.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): arquitectura actual, contratos y diseño previsto.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): registro de decisiones técnicas (ADR-001 a ADR-025).
- [`AGENTS.md`](AGENTS.md): reglas de alcance, seguridad y metodología permanente.

## Licencia

Pendiente de decisión antes del lanzamiento open source del MVP (ver ADR-007 en [`docs/DECISIONS.md`](docs/DECISIONS.md)). El paquete permanece marcado como `private` y `UNLICENSED` hasta que se acuerde la licencia definitiva.
