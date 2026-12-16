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

## 3. Estado actual (Fase 0.4-A — PA-1 y PA-2)

La fundación de contratos, el núcleo en memoria y el `MockProvider` se mantienen. Se añaden los contratos y el motor determinista de permisos (PA-1) y la encapsulación de registros con frontera central de autorización en `TaskEngine` (PA-2). No hay persistencia, proveedores reales ni dependencias nuevas:

```text
src/
├── contracts/
│   ├── common.ts          IDs e instantes ISO 8601
│   ├── task.ts            Task, TaskStatus, TaskPriority
│   ├── agent.ts           Agent, AgentRole, AgentTier
│   ├── provider.ts        Provider y ProviderExecuteOptions
│   ├── task-result.ts     TaskResult, TaskError, TokenUsage
│   ├── event.ts           Event, EventType
│   ├── permission.ts      Subject, Action, Resource, Effect, Policy, PermissionDecision
│   └── index.ts           Re-exportación type-only
├── core/
│   ├── task-registry.ts   Registro interno de tareas (no exportado públicamente)
│   ├── task-state-machine.ts  Transiciones validadas
│   ├── agent-registry.ts  Registro interno de agentes (no exportado públicamente)
│   ├── provider-registry.ts   Registro interno de proveedores (no exportado públicamente)
│   ├── registry-views.ts  Vistas de solo lectura de los registros
│   ├── permission-engine.ts   Motor determinista de permisos
│   ├── task-engine.ts     Ejecución, cancelación, autorización y eventos
│   ├── errors.ts          Errores de dominio del núcleo
│   ├── immutable.ts       Clonado/congelado de datos planos
│   ├── runtime.ts         Reloj e IDs inyectables
│   └── index.ts           Exportación pública del núcleo
├── adapters/
│   ├── mock-provider.ts   MockProvider offline y configurable
│   └── index.ts           Exportación pública de adaptadores
└── index.ts               Punto de entrada público
```

Regla de dependencias actual: `contracts` no importa nada fuera de `contracts`; `core` depende solo de `contracts`; `adapters` depende solo de `contracts`; `src/index.ts` re-exporta contratos, núcleo y adaptadores. Los registros mutables son internos del núcleo y no se re-exportan; el consumo externo usa las vistas de solo lectura y los métodos autorizados de `TaskEngine`.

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
| `Subject` | `id`, `kind`, `agentId?`, `taskId?` | Identidad procedente de una frontera de confianza; nunca derivada del contenido de una tarea. |
| `Action` | `string` validado | Acción solicitada, por ejemplo `task.create`, `task.queue`, `task.start`, `task.cancel`, `agent.register`, `provider.register`. |
| `Resource` | `type`, `id` | Recurso protegido (`task`, `agent`, `provider`, `result`, `policy`, `system`). |
| `Effect` | `"allow"` o `"deny"` | Efecto de política o decisión. |
| `Policy` | `id`, `effect`, `subjects`, `actions`, `resources`, `description?` | Patrones con `*`; listas no vacías; identificadores únicos. |
| `PermissionDecision` | `allowed`, `effect`, `reasonCode`, `reason`, `policyId?`, `subjectId`, `action`, `resource`, `evaluatedAt` | Decisión congelada y verificable; motivos `explicit-deny`, `explicit-allow` y `default-deny`. |

Convenciones:

- IDs como `string` opacos (sin formato impuesto todavía).
- Fechas como `IsoTimestamp` (ISO 8601 UTC).
- Propiedades `readonly`: los contratos describen datos inmutables en tránsito.
- Sin clases ni lógica en los contratos; la validación en runtime llegará con las fronteras de ejecución.

## 6. Flujo actual (Fase 0.4-A)

1. `registerProvider` y `registerAgent` autorizan `provider.register` y `agent.register` con un `Subject` explícito; solo después escriben en los registros internos.
2. `TaskEngine.createTask(subject, request)` autoriza `task.create` sobre `task:<id>` (o el recurso virtual `task:new` si no se indica `id`), crea la tarea en `pending` y emite `task.created`.
3. `queueTask(subject, taskId, agentId)` autoriza `task.queue` sobre `task:<id>`, valida que el agente exista, esté habilitado y que su proveedor exista; asigna el agente y pasa a `queued` con `task.queued`.
4. `startTask(subject, taskId)` autoriza `task.start` sobre `task:<id>`, adquiere el turno síncronamente, pasa a `running`, emite `task.started` y llama a `Provider.execute(task, agent, { signal })`. En pruebas puede usarse `MockProvider`.
5. El resultado se valida y normaliza; el motor aplica la transición interna a `succeeded`, `failed` o `cancelled`, conserva el resultado y emite el evento terminal correspondiente.
6. `cancelTask(subject, taskId)` autoriza `task.cancel` sobre `task:<id>` y aplica la cancelación lógica.
7. Si la autorización deniega, se lanza `PermissionDeniedError` antes de cualquier mutación o evento.

Resolución de conflictos del motor de permisos:

| Orden | Condición | Resultado | `reasonCode` |
|---|---|---|---|
| 1 | Alguna política `deny` coincide | Denegar | `explicit-deny` |
| 2 | Ninguna `deny` coincide y alguna `allow` coincide | Permitir | `explicit-allow` |
| 3 | Ninguna política coincide | Denegar | `default-deny` |

Entre políticas del mismo efecto prevalece la más específica (mayor número de caracteres literales en los patrones coincidentes) y, en empate, el `id` de política lexicográficamente menor.

Frontera de confianza y enforcement:

- La identidad (`Subject`) la construye el llamador de confianza (host, autenticación o futuro runtime de agentes) y se pasa explícitamente. El núcleo no lee identidad de `Task.description`, `Task.metadata` ni del resultado de un proveedor.
- No hay un actor administrador implícito: cualquier sujeto, incluido uno llamado `admin`, debe estar autorizado por una política. La concesión de `agent.register` y `provider.register` al host es una decisión explícita de sus políticas.
- `TaskEngine` tiene un único punto de autorización antes de cada operación pública mutante. Las transiciones internas consecuentes a una operación ya autorizada no se reautorizan y viven en métodos `#private` no accesibles desde fuera.
- Los registros mutables son privados del motor. Las propiedades públicas `taskRegistry`, `agentRegistry` y `providerRegistry` son vistas congeladas de solo lectura sin métodos de mutación.

Detalles de funcionamiento actual:

- **Concurrencia:** máximo una ejecución activa por instancia de `TaskEngine`. Si se intenta iniciar otra tarea mientras hay una activa, se rechaza con `EngineBusyError` y la segunda permanece `queued`. No hay scheduler ni cola persistente.
- **Cancelación:** `cancelTask` permite `pending/queued/running -> cancelled`. En ejecución aborta la señal cooperativa y marca la tarea como `cancelled` de inmediato, pero mantiene el turno ocupado hasta que la promesa del proveedor termina. Las respuestas tardías se ignoran. Si el proveedor ignora el `AbortSignal`, el turno sigue ocupado.
- **Eventos:** suscripción mediante `TaskEngine.subscribe`; emisión síncrona ordenada con cola interna para preservar el orden por tarea ante reentrada. Los errores de observadores se aíslan. No es todavía un EventBus general. Una operación denegada no emite eventos.
- **Inmutabilidad:** tareas, agentes, eventos, decisiones y resultados se almacenan/emiten congelados; los metadatos planos se clonan. Los proveedores se guardan por referencia para permitir su estado interno.
- **MockProvider:** implementa `Provider` sin red, créditos ni dependencias; configura respuestas de éxito, fallo o excepción, retrasos, cancelación cooperativa y respuestas tardías que ignoran el `AbortSignal`, con reloj inyectable y registro congelado de invocaciones.
- **Datos:** sin persistencia; resultados, tareas e invocaciones del mock viven solo en memoria del proceso.
- **Lecturas:** `getTask`, `getResult` y las vistas de solo lectura siguen siendo públicas sin autorización en esta subfase; es una deuda explícita.

Los límites y decisiones asociadas se registran en `docs/DECISIONS.md` (ADR-008 a ADR-019).

## 7. Evolución

- **Persistencia:** empezar en memoria; añadir SQLite solo si se justifica.
- **Proveedores:** un adaptador por proveedor, sin lógica compartida implícita; `MockProvider` está disponible desde la Fase 0.3 y los proveedores reales quedan para fases posteriores con autorización expresa.
- **Permisos:** deny-by-default en acciones externas.
- **Memoria:** separar contexto de tarea de conocimiento persistente.
- **Dashboard:** consumidor de eventos, nunca fuente de verdad.
- **MCP:** interfaz oficial sobre el núcleo, sin duplicar reglas.

## 8. Fuera de alcance (Fase 0.4-A)

Quedan fuera PA-3 a PA-6 de la propuesta de seguridad, la auditoría persistente de permisos, la autorización de lecturas, dashboard, proveedores reales, FreeLLMAPI, claves API, modelos de pago, MCP, persistencia/SQLite, memoria, scheduler avanzado, bus de eventos general, métricas y publicación. Tampoco hay timeout automático para proveedores que ignoran la cancelación.
