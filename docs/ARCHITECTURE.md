# Arquitectura

## 1. Visión

Universal Agent Orchestrator (UAO) coordina agentes de distintos proveedores mediante una capa común, con un foco claro: **maximizar la calidad del desarrollo por token consumido**, no ejecutar muchos agentes en paralelo. El núcleo no debe conocer detalles de Codex, Antigravity CLI, OpenCode ni de ningún otro proveedor: solo contratos y capacidades.

Objetivos de diseño:

- Ejecutores intercambiables (Codex y Antigravity CLI en el MVP; otros proveedores después).
- Un único ejecutor por defecto; delegación explícita solo cuando aporte valor demostrable.
- Reutilización de contexto compartido y detección de trabajo redundante para evitar consumo innecesario de tokens.
- Ejecución con presupuesto adicional de 0 €; modelos o servicios de pago solo con autorización.
- Trazabilidad real de tareas, permisos, eventos y consumo.
- Portabilidad Linux/Windows y bajo consumo de recursos.

## 2. Principios

1. **Contratos primero.** Las fronteras se definen como tipos puros antes de implementar.
2. **Agnóstico de proveedor.** Los adaptadores traducen; el núcleo orquesta.
3. **Dependencias mínimas.** Cero dependencias de runtime en la fundación.
4. **Modularidad pragmática.** Módulos claros, sin capas ceremoniales ni archivos vacíos.
5. **Seguridad explícita.** Permisos, secretos y acciones externas se autorizan de forma deliberada.
6. **Portabilidad.** Node.js y npm, sin scripts dependientes de shell.

## 3. Estado actual (Fase 0.5-A completada — contexto compartido y compatibilidad Windows)

La fundación de contratos, el núcleo en memoria, el `MockProvider`, el motor determinista de permisos, el endurecimiento de Fase 0.4-B y la infraestructura de contexto compartido versionado de **Fase 0.5-A** están implementados y probados en Windows nativo (141 pruebas del núcleo y 17 pruebas del dashboard). Siguen sin implementarse la detección de trabajo redundante y métricas reales (Fase 0.5-B), los adaptadores CLI reales (Fase 0.6), la conexión real del dashboard (Fase 0.7) y el acceso remoto privado (**UAO Remote Control**, Fase 0.8):

```text
src/
├── contracts/
│   ├── common.ts          IDs (incluye ContextId, ContextScopeId, ContextVersionId) e instantes ISO 8601
│   ├── task.ts            Task, TaskStatus, TaskPriority
│   ├── agent.ts           Agent, AgentRole, AgentTier
│   ├── provider.ts        Provider y ProviderExecuteOptions
│   ├── task-result.ts     TaskResult, TaskError, TokenUsage
│   ├── event.ts           Event, EventType (incluye context.created/updated/invalidated/referenced)
│   ├── permission.ts      Subject, Action, Resource (incluye "context"), Policy, PermissionDecision y auditoría
│   ├── context.ts         ContextKind, ContextContent, ContextReference, ContextProvenance, ContextRecord, TaskContextReferenceStatus
│   └── index.ts           Re-exportación type-only
├── core/
│   ├── task-registry.ts        Registro interno de tareas (no exportado públicamente)
│   ├── task-state-machine.ts   Transiciones validadas
│   ├── agent-registry.ts       Registro interno de agentes (no exportado públicamente)
│   ├── provider-registry.ts    Registro interno de proveedores (no exportado públicamente)
│   ├── shared-context-store.ts Almacén interno versionado de contexto compartido (no exportado públicamente)
│   ├── permission-audit-log.ts Registro acotado interno de auditoría (no exportado públicamente)
│   ├── registry-views.ts       Vistas de solo lectura autorizadas (incluye ProviderSummary, auditLog y ReadonlyContextStore)
│   ├── permission-engine.ts    Motor determinista de permisos
│   ├── sanitization.ts         Redacción centralizada de secretos, detección de patrones conocidos y límites de tamaño
│   ├── task-engine.ts          Ejecución, timeouts, cancelación, recuperación, autorización, contexto compartido y eventos
│   ├── errors.ts               Errores de dominio del núcleo (incluye errores de contexto compartido)
│   ├── immutable.ts            Clonado/congelado endurecido de datos planos
│   ├── runtime.ts              Reloj, IDs y validaciones de frontera en runtime
│   └── index.ts                Exportación pública del núcleo
├── adapters/
│   ├── mock-provider.ts   MockProvider offline y configurable
│   └── index.ts           Exportación pública de adaptadores
└── index.ts               Punto de entrada público
```

Regla de dependencias actual: `contracts` no importa nada fuera de `contracts`; `core` depende solo de `contracts`; `adapters` depende solo de `contracts`; `src/index.ts` re-exporta contratos, núcleo y adaptadores. Los registros mutables son internos del núcleo y no se re-exportan; el consumo externo usa las vistas de solo lectura y los métodos autorizados de `TaskEngine`.

## 4. Arquitectura prevista

```text
┌─────────────────────────────────────────────────────┐
│ Interfaces: CLI · Dashboard interactivo · MCP (post)│
├─────────────────────────────────────────────────────┤
│ Núcleo: motor de tareas · contexto compartido ·     │
│         detector de redundancia · eventos           │
├─────────────────────────────────────────────────────┤
│ Adaptadores: Codex CLI · Antigravity CLI · Mock ... │
├─────────────────────────────────────────────────────┤
│ Transversal: permisos · auditoría · métricas        │
└─────────────────────────────────────────────────────┘
              Todos dependen de src/contracts
```

Dirección permitida: `interfaces` y `adaptadores` → `núcleo` → `contratos`. Los contratos no dependen de nadie. Los adaptadores no se llaman entre sí.

Componentes previstos:

| Componente | Responsabilidad | Alcance |
|---|---|---|
| Motor de tareas | Crear, asignar, ejecutar, cancelar, aplicar timeouts y recuperar turnos atascados. | Implementado (0.4-B3) |
| Permisos y auditoría | Autorizar mutaciones, lecturas, eventos y recuperación; registrar decisiones en memoria acotada. | Implementado (0.4-A, 0.4-B2 y 0.4-B3) |
| Contexto compartido | Compartir información compacta, versionada, aislada por ámbito y autorizada entre agentes y tareas. | Implementado (Fase 0.5-A) |
| Detector de redundancia | Identificar lecturas, contexto duplicado o tareas equivalentes para reutilizar resultados. | MVP (Fase 0.5-B) |
| Métricas | Registrar duración, tokens reales reportados, aciertos de reutilización y trabajo evitado. | MVP (Fase 0.5-B) |
| Adaptadores CLI | Implementar `Provider` para Codex CLI y Antigravity CLI y contratos de intervención humana compatibles. | MVP (Fase 0.6) |
| Dashboard interactivo | Visualizar agentes, tareas, permisos, contexto, bandeja local de intervención y métricas en tiempo real y en demo pública. | MVP (Fase 0.7; UI simulada en `dashboard/` y `demo/`) |
| UAO Remote Control | Panel privado remoto autenticado y móvil para aprobar/rechazar solicitudes y supervisar agentes fuera de casa (separado de `demo/`). | Planificado (Fases 0.6–0.8; no bloqueante para 1.0-MVP) |
| Persistencia / SQLite | Persistir tareas, resultados, contexto y auditoría entre reinicios. | Post-MVP |
| Orquestador automático / MCP | Selección adaptativa de ejecutor y exposición mediante servidor MCP. | Post-MVP |

## 5. Contratos

| Contrato | Campos clave | Notas |
|---|---|---|
| `Task` | `id`, `description`, `status`, `priority`, `createdAt`, `parentId?`, `assignedAgentId?` | Unidad de trabajo; `status`: `pending`/`queued`/`running`/`succeeded`/`failed`/`cancelled`; admite jerarquía por `parentId`. |
| `Agent` | `id`, `name`, `providerId`, `role`, `tier`, `enabled` | `role`: orchestrator/worker; `tier`: free/premium. |
| `Provider` | `id`, `name`, `execute(task, agent, options?)` | Frontera única con APIs/CLIs externas; `options.signal` es un `AbortSignal` cooperativo opcional. |
| `TaskResult` | `taskId`, `agentId`, `status`, `output`, `error`, `startedAt`, `finishedAt`, `usage?` | Resultado normalizado; `output`/`error` según estado. |
| `Event` | `id`, `type`, `timestamp`, `taskId?`, `agentId?`, `payload` | Inmutable; `EventType` incluye `task.queued` y eventos de contexto (`context.created`, `context.updated`, `context.invalidated`, `context.referenced`). |
| `Subject` | `id`, `kind`, `agentId?`, `taskId?` | Identidad procedente de una frontera de confianza; nunca derivada del contenido de una tarea. |
| `Action` | `string` validado | Acción solicitada, por ejemplo `task.*`, `result.read`, `agent.*`, `provider.*`, `context.create/read/list/update/update-any/invalidate/invalidate-any/reference`, `event.subscribe`, `audit.read`. |
| `Resource` | `type`, `id` | Recurso protegido (`task`, `agent`, `provider`, `result`, `policy`, `audit`, `event`, `system`, `context`). |
| `ContextRecord` | `id`, `scopeId`, `kind`, `title`, `content`, `version`, `versionId`, `createdAt`, `ownerSubjectId`, `provenance`, `status`, `isCurrent`, `latestVersion`, `latestVersionId`, `previousVersionId?`, `references?`, `invalidatedAt?`, `invalidationReason?` | Instantánea congelada de una versión de contexto (`ContextKind` de 9 categorías y `ContextContent` discriminado `text`/`structured`/`reference`). |
| `TaskContextReferenceStatus` | `taskId`, `scopeId`, `contextId`, `version`, `versionId`, `referencedAt`, `referencedBySubjectId`, `status`, `stale`, `latestVersion`, `latestVersionId` | Referencia inmutable de una tarea a una versión de contexto con estado de vigencia en vivo (`active`/`superseded`/`invalidated`). |
| `Effect` | `"allow"` o `"deny"` | Efecto de política o decisión. |
| `Policy` | `id`, `effect`, `subjects`, `actions`, `resources`, `description?` | Patrones con `*`; listas no vacías; identificadores únicos. |
| `PermissionDecision` | `allowed`, `effect`, `reasonCode`, `reason`, `policyId?`, `subjectId`, `action`, `resource`, `evaluatedAt` | Decisión congelada y verificable; motivos `explicit-deny`, `explicit-allow` y `default-deny`. |
| `PermissionAuditEntry` | `sequence`, `timestamp`, `subjectId`, `subjectKind`, `action`, `resource`, `allowed`, `effect`, `reasonCode`, `policyId?` | Entrada inmutable de auditoría en memoria sin payloads ni secretos. |
| `PermissionAuditSnapshot` | `entries`, `maxEntries`, `totalRecorded`, `droppedEntries` | Instantánea congelada del registro acotado de auditoría. |

Convenciones:

- IDs como `string` opacos (sin formato impuesto todavía).
- Fechas como `IsoTimestamp` (ISO 8601 UTC).
- Propiedades `readonly`: los contratos describen datos inmutables en tránsito.
- Sin clases ni lógica en los contratos; la validación en runtime llegará con las fronteras de ejecución.

## 6. Flujo actual (Fase 0.4-B completada)

1. `registerProvider` y `registerAgent` autorizan `provider.register` y `agent.register` con un `Subject` explícito; solo después escriben en los registros internos.
2. `TaskEngine.createTask(subject, request)` autoriza `task.create` sobre `task:<id>` (o el recurso virtual `task:new` si no se indica `id`), crea la tarea en `pending` y emite `task.created`.
3. `queueTask(subject, taskId, agentId)` autoriza `task.queue` sobre `task:<id>`, valida que el agente exista, esté habilitado y que su proveedor exista; asigna el agente y pasa a `queued` con `task.queued`.
4. `startTask(subject, taskId, options?)` autoriza `task.start` sobre `task:<id>`, adquiere el turno síncronamente, pasa a `running`, emite `task.started`, arma el temporizador de timeout configurable y llama a `Provider.execute(task, agent, { signal })`. En pruebas puede usarse `MockProvider`.
5. El resultado se valida, redacta contra secretos conocidos y acota en tamaño (`sanitization.ts`); el motor aplica una única transición terminal a `succeeded`, `failed` o `cancelled`, conserva el resultado y emite un único evento terminal con motivo verificable (`completed`, `cancelled`, `timeout`, `provider_failure`, `provider_error`, `invalid_result` o `internal_error`).
6. `cancelTask(subject, taskId)` autoriza `task.cancel` sobre `task:<id>`, limpia el temporizador de timeout si estaba activo y aplica la cancelación lógica.
7. `getTask(subject, taskId)`, `getResult(subject, taskId)`, las vistas de registros (`taskRegistry`, `agentRegistry`, `providerRegistry`), `subscribe(subject, listener)`, `getExecutionState(subject)`, `recoverExecutionSlot(subject)` y `auditLog` (`list`/`snapshot`) autorizan cada acceso con `PermissionEngine` antes de consultar o actuar.
8. Toda decisión `allow`/`deny` de la frontera central se registra en el búfer acotado en memoria (`auditLog`) sin almacenar secretos ni payloads. Si la autorización deniega, se lanza `PermissionDeniedError` antes de mutar estado, consultar existencia o emitir eventos.

Resolución de conflictos del motor de permisos:

| Orden | Condición | Resultado | `reasonCode` |
|---|---|---|---|
| 1 | Alguna política `deny` coincide | Denegar | `explicit-deny` |
| 2 | Ninguna `deny` coincide y alguna `allow` coincide | Permitir | `explicit-allow` |
| 3 | Ninguna política coincide | Denegar | `default-deny` |

Entre políticas del mismo efecto prevalece la más específica (mayor número de caracteres literales en los patrones coincidentes) y, en empate, el `id` de política lexicográficamente menor.

Frontera de confianza y enforcement:

- La identidad (`Subject`) la construye el llamador de confianza (host, autenticación o futuro runtime de agentes) y se pasa explícitamente. Se valida en runtime como objeto plano sin propiedades extra ni inconsistencias entre `kind`, `id` y `agentId`. El núcleo nunca lee identidad de `Task.description`, `Task.metadata` ni del resultado de un proveedor.
- No hay un actor administrador implícito: cualquier sujeto, incluido uno llamado `admin`, debe estar autorizado por una política. La concesión de `agent.register`, `provider.register`, lecturas o auditoría es siempre una decisión explícita de sus políticas.
- `TaskEngine` tiene un único punto de autorización antes de cada operación pública (mutante, de lectura, de suscripción o de auditoría). Las transiciones internas consecuentes a una operación ya autorizada no se reautorizan y viven en métodos `#private` no accesibles desde fuera.
- Los registros mutables y el registro de auditoría son privados del motor. Las propiedades públicas `taskRegistry`, `agentRegistry`, `providerRegistry` y `auditLog` son vistas congeladas de solo lectura y autorizadas por sujeto; `providerRegistry` expone resúmenes `ProviderSummary` (`{ id, name }`) sin `execute`.

Detalles de funcionamiento actual:

- **Concurrencia, timeouts y drenaje:** máximo una ejecución activa por instancia de `TaskEngine`. `executionTimeoutMs` (por defecto 60s) y `StartTaskOptions.timeoutMs` limitan cada ejecución. Si el proveedor ignora `AbortSignal` tras un timeout o cancelación, la tarea finaliza lógicamente pero el turno permanece en fase `"draining"` (`busy: true`) hasta la detención efectiva o hasta que un sujeto autorizado con `system.recover` ejecute `recoverExecutionSlot`, rastreando las ejecuciones huérfanas y descartando resultados tardíos.
- **Estabilidad ante fallos de reloj o IDs:** fuera de una ejecución activa, `clock` e `idGenerator` inválidos siguen lanzando `TypeError`; durante una ejecución ya en `running`, el motor aplica respaldos monotónicos e identificadores de eventos de respaldo para impedir tareas atascadas en `running`.
- **Redacción y límites de tamaño:** `sanitization.ts` centraliza la redacción de secretos conocidos y limita `TaskResult.output` (por defecto 64 KiB) y `TaskError.message` (por defecto 1 KiB).
- **Eventos:** suscripción autorizada mediante `TaskEngine.subscribe(subject, listener)` (`event.subscribe` sobre `event:task`); emisión síncrona ordenada con cola interna para preservar el orden por tarea ante reentrada y entrega filtrada por `task.read` usando una copia congelada del `Subject`. Los errores de observadores se aíslan. No es todavía un EventBus general. Una operación denegada no emite eventos.
- **Lecturas y enumeraciones:** `getTask`, `getResult` y las vistas aplican deny-by-default antes de consultar existencia; `list`/`listByStatus` filtran elemento a elemento por `<tipo>.read` para evitar fugas de recursos restringidos.
- **Auditoría en memoria:** `TaskEngine.auditLog` registra decisiones `allow`/`deny` en un búfer FIFO acotado (por defecto `1000` entradas, configurable vía `maxAuditEntries`), congelado, sin secretos ni payloads y accesible únicamente con `audit.read` sobre `audit:permissions`.
- **Inmutabilidad:** tareas, agentes, resúmenes de proveedores, eventos, decisiones, auditoría y resultados se almacenan/emiten congelados; los metadatos planos se clonan de forma endurecida (ADR-021).
- **MockProvider:** implementa `Provider` sin red, créditos ni dependencias; configura respuestas de éxito, fallo o excepción, retrasos, cancelación cooperativa y respuestas tardías que ignoran el `AbortSignal`, con reloj inyectable y registro congelado de invocaciones.
- **Datos:** sin persistencia; resultados, tareas, auditoría e invocaciones del mock viven solo en memoria del proceso.

Los límites y decisiones asociadas se registran en `docs/DECISIONS.md` (ADR-008 a ADR-028).

### 6.1 Contexto compartido (Fase 0.5-A)

- **Encapsulación y API:** `SharedContextStore` es interno de `TaskEngine`. Las escrituras e integración pasan por métodos autorizados (`publishContext`, `updateContext`, `invalidateContext`, `referenceTaskContext`, `getTaskContextReferences`, `subscribeContext`) y las lecturas por la vista congelada `engine.contextStore` (`get`, `getVersion`, `getHistory`, `has`, `list`).
- **Ámbitos estrictos:** todo elemento exige `scopeId` y `contextId` sin el carácter `:` (máximo 60 caracteres, excluyendo `"all"` y `"new"` como `contextId`), de modo que el identificador de recurso `context:<scopeId>:<contextId>` es inyectivo y las políticas por ámbito (`context:run-001:*`) no pueden cruzarse. No existe enumeración global entre ámbitos. Las referencias entre contextos y las referencias asociadas a una tarea exigen pertenecer al mismo `scopeId` (`ContextScopeMismatchError`).
- **Versionado inmutable y vigencia:** las actualizaciones exigen `expectedVersion` (`ContextVersionConflictError` si no coincide), crean una nueva versión `v+1` con `previousVersionId` y nunca mutan versiones anteriores. La invalidación marca el elemento como `invalidated` conservando el historial e impidiendo actualizaciones o nuevas referencias posteriores (`ContextInvalidatedError`). Los fallos de validación son atómicos y no alteran el estado previo.
- **Permisos y confidencialidad:** política deny-by-default sobre `PermissionEngine` separada de tareas y agentes. Se distinguen `context.create`, `context.read`, `context.list`, `context.update` (propietario), `context.update-any` (otros sujetos), `context.invalidate` (propietario), `context.invalidate-any` (otros sujetos), `context.reference` y `event.subscribe` sobre `event:context`. Sin `context.read`, las respuestas de escritura se proyectan redactadas y `ContextVersionConflictError` oculta `currentVersion`. En `PermissionAuditLog`, tanto `scopeId` como `contextId` se anonimizan mediante referencias opacas HMAC por instancia.
- **Protección de datos y límites:** validación estricta de objetos planos sin accessors/claves prohibidas, clonado profundo inmutable, límites configurables (`maxContextEntries: 1000`, `maxContextVersionsPerEntry: 50`, `maxContextContentBytes: 32 KiB`, metadatos `8 KiB`) y rechazo previo al almacenamiento ante patrones conocidos de secretos o campos de credenciales (`apiKey`, `token`, `password`, etc.). Como límite conocido, la detección por patrones no sustituye el aislamiento de credenciales en el host ni detecta secretos opacos sin formato reconocible.
- **Eventos estructurales y preparación para Dashboard / Fase 0.5-B:** `subscribeContext` emite `context.created`, `context.updated`, `context.invalidated` y `context.referenced` con metadatos estructurales (sin contenido, títulos ni metadatos privados), filtrados por `context.read` y `task.read`. Para la **Fase 0.5-B**, los campos `scopeId`, `kind`, `tags`, `provenance.sourceTaskId`, `references` y `TaskContextReferenceStatus` ofrecen los puntos de anclaje deterministas para detectar lecturas repetidas, trabajo equivalente y referencias obsoletas sin heurísticas prematuras. Para el **Dashboard (Fase 0.7)**, el futuro `CoreDataSource` (sobre `DashboardDataSource` en un host Node.js local) proyectará estos eventos y vistas sin modificar la interfaz visual actual ni debilitar `PermissionEngine`.

## 7. Evolución

- **Seguridad primero:** cerrar autorización de lecturas, auditoría en memoria y timeouts de ejecución antes de abrir adaptadores reales o dashboard.
- **Eficiencia por token:** introducir contexto compartido en sesión y detección de trabajo redundante en memoria antes de considerar persistencia en disco.
- **Proveedores:** un adaptador por proveedor, sin lógica compartida implícita; `MockProvider` está disponible desde la Fase 0.3 y los primeros adaptadores reales del MVP serán Codex CLI y Antigravity CLI con autorización expresa.
- **Permisos:** deny-by-default en acciones externas y mutaciones internas.
- **Dashboard y demo:** consumidor de eventos y frontera controlada sobre el núcleo, nunca fuente de verdad; la demo pública funcionará a coste 0 € sin secretos en cliente.
- **Post-MVP:** persistencia SQLite, servidor MCP, concurrencia avanzada y proveedores adicionales (OpenCode, FreeLLMAPI y otros) quedan para fases posteriores al 31 de diciembre de 2026.

## 8. Fuera de alcance actual (estado tras Fase 0.5-A)

A día de hoy siguen sin implementarse: detección de trabajo redundante y métricas agregadas reales (Fase 0.5-B), adaptadores reales de Codex CLI y Antigravity CLI y contratos de intervención humana (Fase 0.6), conexión real del dashboard con `TaskEngine` y bandeja local de solicitudes (Fase 0.7), acceso remoto privado autenticado (**UAO Remote Control**, Fase 0.8), persistencia/SQLite, MCP, scheduler avanzado y licencia/publicación. El `dev-runner` interno (`tools/dev-runner/`) permanece temporalmente aparcado. La hoja de ruta y la separación entre MVP (Hack Club Clanker) y Post-MVP están en [`docs/ROADMAP.md`](ROADMAP.md).
