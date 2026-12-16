# Arquitectura

## 1. Visión

Universal Agent Orchestrator coordina agentes de distintos proveedores mediante una capa común. El núcleo no debe conocer detalles de OpenCode, Codex, Antigravity, FreeLLMAPI ni de ningún otro proveedor: solo contratos y capacidades.

Objetivos de diseño:

- Intercambiabilidad de orquestadores y trabajadores.
- Delegación opcional y explícita.
- Ejecución gratuita por defecto; premium solo con autorización.
- Trazabilidad de tareas, eventos y consumo.
- Portabilidad Linux/Windows y bajo consumo de recursos.

## 2. Principios

1. **Contratos primero.** Las fronteras se definen como tipos puros antes de implementar.
2. **Agnóstico de proveedor.** Los adaptadores traducen; el núcleo orquesta.
3. **Dependencias mínimas.** Cero dependencias de runtime en la fundación.
4. **Modularidad pragmática.** Módulos claros, sin capas ceremoniales ni archivos vacíos.
5. **Seguridad explícita.** Permisos, secretos y acciones externas se autorizan de forma deliberada.
6. **Portabilidad.** Node.js y npm, sin scripts dependientes de shell.

## 3. Estado actual (Fase 0.3)

La fundación de contratos y el núcleo en memoria se mantienen, y se añade un `MockProvider` reutilizable sin persistencia ni proveedores reales:

```text
src/
├── contracts/
│   ├── common.ts          IDs e instantes ISO 8601
│   ├── task.ts            Task, TaskStatus, TaskPriority
│   ├── agent.ts           Agent, AgentRole, AgentTier
│   ├── provider.ts        Provider y ProviderExecuteOptions
│   ├── task-result.ts     TaskResult, TaskError, TokenUsage
│   ├── event.ts           Event, EventType
│   └── index.ts           Re-exportación type-only
├── core/
│   ├── task-registry.ts   Registro de tareas
│   ├── task-state-machine.ts  Transiciones validadas
│   ├── agent-registry.ts  Registro de agentes
│   ├── provider-registry.ts   Registro de proveedores
│   ├── task-engine.ts     Ejecución, cancelación y eventos
│   ├── errors.ts          Errores de dominio del núcleo
│   ├── immutable.ts       Clonado/congelado de datos planos
│   ├── runtime.ts         Reloj e IDs inyectables
│   └── index.ts           Exportación pública del núcleo
├── adapters/
│   ├── mock-provider.ts   MockProvider offline y configurable
│   └── index.ts           Exportación pública de adaptadores
└── index.ts               Punto de entrada público
```

Regla de dependencias actual: `contracts` no importa nada fuera de `contracts`; `core` depende solo de `contracts`; `adapters` depende solo de `contracts`; `src/index.ts` re-exporta contratos, núcleo y adaptadores.

## 4. Arquitectura prevista

```text
┌─────────────────────────────────────────────────────┐
│ Interfaces: CLI · MCP · Dashboard                   │
├─────────────────────────────────────────────────────┤
│ Núcleo: orquestador · motor de tareas · registro    │
│         de agentes · bus de eventos                 │
├─────────────────────────────────────────────────────┤
│ Adaptadores: OpenCode · Codex · Antigravity · ...   │
├─────────────────────────────────────────────────────┤
│ Transversal: permisos · memoria · métricas          │
└─────────────────────────────────────────────────────┘
              Todos dependen de src/contracts
```

Dirección permitida: `interfaces` y `adaptadores` → `núcleo` → `contratos`. Los contratos no dependen de nadie. Los adaptadores no se llaman entre sí.

Componentes previstos:

| Componente | Responsabilidad |
|---|---|
| Motor de tareas | Crear, asignar, ejecutar y cerrar tareas; gestionar estados. |
| Orquestador | Elegir agente/proveedor y decidir delegaciones. |
| Registro de agentes | Mantener agentes disponibles, roles y estado. |
| Bus de eventos | Publicar eventos de dominio para métricas y dashboard. |
| Adaptadores | Implementar `Provider` para cada proveedor autorizado. |
| Permisos | Autorizar acciones y acceso a recursos. |
| Memoria | Persistir contexto y resultados entre tareas. |
| Métricas | Registrar duración, tokens y errores. |

## 5. Contratos

| Contrato | Campos clave | Notas |
|---|---|---|
| `Task` | `id`, `description`, `status`, `priority`, `createdAt`, `parentId?`, `assignedAgentId?` | Unidad de trabajo; `status`: `pending`/`queued`/`running`/`succeeded`/`failed`/`cancelled`; admite jerarquía por `parentId`. |
| `Agent` | `id`, `name`, `providerId`, `role`, `tier`, `enabled` | `role`: orchestrator/worker; `tier`: free/premium. |
| `Provider` | `id`, `name`, `execute(task, agent, options?)` | Frontera única con APIs/CLIs externas; `options.signal` es un `AbortSignal` cooperativo opcional. |
| `TaskResult` | `taskId`, `agentId`, `status`, `output`, `error`, `startedAt`, `finishedAt`, `usage?` | Resultado normalizado; `output`/`error` según estado. |
| `Event` | `id`, `type`, `timestamp`, `taskId?`, `agentId?`, `payload` | Inmutable; `EventType` incluye `task.queued`; el éxito se emite como `task.succeeded`. |

Convenciones:

- IDs como `string` opacos (sin formato impuesto todavía).
- Fechas como `IsoTimestamp` (ISO 8601 UTC).
- Propiedades `readonly`: los contratos describen datos inmutables en tránsito.
- Sin clases ni lógica en los contratos; la validación en runtime llegará con las fronteras de ejecución.

## 6. Flujo actual (Fase 0.3)

1. `TaskEngine.createTask` crea una `Task` en `pending` y emite `task.created`.
2. `queueTask` valida que el agente exista, esté habilitado y que su proveedor exista; asigna el agente y pasa a `queued` con `task.queued`.
3. `startTask` adquiere el turno síncronamente, pasa a `running`, emite `task.started` y llama a `Provider.execute(task, agent, { signal })`. En pruebas puede usarse `MockProvider`.
4. El resultado se valida y normaliza; el motor actualiza a `succeeded`, `failed` o `cancelled`, conserva el resultado y emite el evento terminal correspondiente.
5. Excepciones síncronas o promesas rechazadas se convierten en un `TaskResult` fallido con mensaje genérico; resultados inválidos se rechazan como `invalid_result`.

Detalles de funcionamiento actual:

- **Concurrencia:** máximo una ejecución activa por instancia de `TaskEngine`. Si se intenta iniciar otra tarea mientras hay una activa, se rechaza con `EngineBusyError` y la segunda permanece `queued`. No hay scheduler ni cola persistente.
- **Cancelación:** `cancelTask` permite `pending/queued/running -> cancelled`. En ejecución aborta la señal cooperativa y marca la tarea como `cancelled` de inmediato, pero mantiene el turno ocupado hasta que la promesa del proveedor termina. Las respuestas tardías se ignoran. Si el proveedor ignora el `AbortSignal`, el turno sigue ocupado.
- **Eventos:** suscripción mediante `TaskEngine.subscribe`; emisión síncrona ordenada con cola interna para preservar el orden por tarea ante reentrada. Los errores de observadores se aíslan. No es todavía un EventBus general.
- **Inmutabilidad:** tareas, agentes, eventos y resultados se almacenan/emiten congelados; los metadatos planos se clonan. Los proveedores se guardan por referencia para permitir su estado interno.
- **MockProvider:** implementa `Provider` sin red, créditos ni dependencias; configura respuestas de éxito, fallo o excepción, retrasos, cancelación cooperativa y respuestas tardías que ignoran el `AbortSignal`, con reloj inyectable y registro congelado de invocaciones.
- **Datos:** sin persistencia; resultados, tareas e invocaciones del mock viven solo en memoria del proceso.

Los límites y decisiones asociadas se registran en `docs/DECISIONS.md` (ADR-008 a ADR-016).

## 7. Evolución

- **Persistencia:** empezar en memoria; añadir SQLite solo si se justifica.
- **Proveedores:** un adaptador por proveedor, sin lógica compartida implícita; `MockProvider` está disponible desde la Fase 0.3 y los proveedores reales quedan para fases posteriores con autorización expresa.
- **Permisos:** deny-by-default en acciones externas.
- **Memoria:** separar contexto de tarea de conocimiento persistente.
- **Dashboard:** consumidor de eventos, nunca fuente de verdad.
- **MCP:** interfaz oficial sobre el núcleo, sin duplicar reglas.

## 8. Fuera de alcance (Fase 0.3)

Dashboard, proveedores reales, FreeLLMAPI, claves API, modelos de pago, MCP, persistencia/SQLite, memoria, permisos de runtime, scheduler avanzado, bus de eventos general, métricas y publicación. Tampoco hay timeout automático para proveedores que ignoran la cancelación.
