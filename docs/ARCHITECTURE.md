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

## 3. Estado actual (`1.0.0`)

La revisión independiente de [0.5-A-R](DECISIONS.md#adr-030) cerró los siete casos de ADR-029. La telemetría interna y el motor de eficiencia consultivo fueron aprobados ([ADR-032](DECISIONS.md#adr-032), [ADR-033](DECISIONS.md#adr-033), [ADR-034](DECISIONS.md#adr-034), [ADR-035](DECISIONS.md#adr-035)). En `0.6-B` se añadió `AcpProvider` ([ADR-036](DECISIONS.md#adr-036)), en `0.7-A`/`0.7.2` el Control Center local y el puente WSL2 ([ADR-037](DECISIONS.md#adr-037), [ADR-038](DECISIONS.md#adr-038)) y entre **`0.8.0` y `0.9.4`** la **Edición Web Pública Funcional**, su persistencia local, grafo extensible, paneles acoplables, demostración interactiva de valor y auditoría de seguridad/privacidad ([ADR-039](DECISIONS.md#adr-039) a [ADR-049](DECISIONS.md#adr-049)) mediante un adaptador mínimo de plataforma (`src/core/platform.ts` en Node.js y `src/core/platform.browser.ts` en navegador) que reutiliza el núcleo real sin duplicarlo ni incluir proveedores Node.js en el bundle público. En **`1.0.0`** ([ADR-050](DECISIONS.md#adr-050)) se formalizó la licencia `Apache-2.0` (`LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES.md`) y la infraestructura de publicación; el repositorio público y GitHub Pages (`https://dipargu.github.io/universal-agent-orchestrator/`) están desplegados y verificados.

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
│   ├── telemetry.ts       RuntimeObservation, TaskTelemetry, AgentMetrics, ExecutionMetrics y ScopeTelemetry
│   ├── efficiency.ts      Contratos del motor consultivo de redundancia y reutilización
│   └── index.ts           Re-exportación type-only
├── core/
│   ├── task-registry.ts        Registro interno de tareas (no exportado públicamente)
│   ├── task-state-machine.ts   Transiciones validadas
│   ├── agent-registry.ts       Registro interno de agentes (no exportado públicamente)
│   ├── provider-registry.ts    Registro interno de proveedores (no exportado públicamente)
│   ├── shared-context-store.ts Almacén interno versionado de contexto compartido (no exportado públicamente)
│   ├── telemetry.ts            Hitos temporales acotados y agregación de ejecuciones autorizadas
│   ├── efficiency.ts           Motor consultivo determinista de detección de trabajo redundante
│   ├── permission-audit-log.ts Registro acotado interno de auditoría (no exportado públicamente)
│   ├── registry-views.ts       Vistas de solo lectura autorizadas (incluye ProviderSummary, auditLog y ReadonlyContextStore)
│   ├── permission-engine.ts    Motor determinista de permisos
│   ├── sanitization.ts         Redacción centralizada de secretos, detección de patrones conocidos y límites de tamaño
│   ├── task-engine.ts          Ejecución, timeouts, cancelación, recuperación, autorización, contexto compartido y eventos
│   ├── errors.ts               Errores de dominio del núcleo (incluye errores de contexto compartido)
│   ├── immutable.ts            Clonado/congelado endurecido de datos planos
│   ├── platform.ts             Adaptador de plataforma Node.js (`node:crypto`, `node:perf_hooks`, `node:util/types`, `Buffer`)
│   ├── platform.browser.ts     Adaptador de plataforma navegador (Web Crypto CSPRNG, RFC 2104 HMAC-SHA256, `performance.now`, `TextEncoder`)
│   ├── runtime.ts              Reloj, IDs y validaciones de frontera en runtime
│   └── index.ts                Exportación pública del núcleo
├── browser/
│   ├── browser-provider.ts     BrowserSimulatedProvider determinista (registrado en `simulatedProviders`, sin red ni LLM real)
│   ├── browser-workspace.ts    BrowserWorkspaceEngine sobre TaskEngine, PermissionEngine, contexto compartido y eficiencia
│   └── index.ts                Exportación del runtime de navegador
├── control-center/
│   ├── local-server.ts    ControlCenterServer local monousuario en loopback (`127.0.0.1`/`::1`)
│   └── index.ts           Exportación del Control Center local
├── providers/
│   ├── acp/               AcpProvider experimental stdio JSON-RPC (preset `agy acp`, solo host)
│   ├── wsl/               AntigravityWslSmokeProvider experimental opt-in (puente WSL2 `uaosmoke`, solo host)
│   └── index.ts           Exportación de adaptadores experimentales del host
├── adapters/
│   ├── mock-provider.ts   MockProvider offline y configurable
│   └── index.ts           Exportación pública de adaptadores
└── index.ts               Punto de entrada público
```

`contracts` solo importa tipos de contratos. El núcleo usa esos contratos y la biblioteca estándar. `MockProvider` comparte las validaciones y la identificación de simulaciones de `core/runtime.ts`. El punto de entrada público oculta los registros mutables y expone vistas de solo lectura y métodos autorizados de `TaskEngine`.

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
| Contexto compartido | Conservar versiones y referencias por ámbito. | 0.5-A-R aprobada |
| Telemetría | Medir tiempos y consumo con procedencia y cobertura explícitas. | 0.5-B aprobada |
| Eficiencia y detección de redundancia | Detectar trabajo equivalente de solo lectura y recomendar reutilización consultiva (`applied: 0`) sin aplicarla automáticamente. | Implementado (0.5-C-R / 0.6-A) |
| Adaptadores CLI | Implementar `Provider` para Antigravity CLI, Codex CLI y contratos de intervención humana compatibles. | `AcpProvider` y puente WSL2 experimentales (0.6-B / 0.7.2); `CodexProvider` pendiente (0.6-C) |
| Dashboard interactivo y Control Center | Visualizar agentes, tareas, permisos, contexto, eficiencia y métricas en la Edición Web Pública (`demo/`, núcleo real + `BrowserSimulatedProvider`) y Control Center local (`src/control-center/`). | Implementado (0.7–0.9.4; bandeja local de intervención humana pendiente) |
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

Los límites y decisiones asociadas se registran en `docs/DECISIONS.md` (ADR-008 a ADR-050).

### 6.1 Contexto compartido (Fase 0.5-A-R)

- **Encapsulación y API:** `SharedContextStore` es interno de `TaskEngine`. Las escrituras e integración pasan por métodos autorizados (`publishContext`, `updateContext`, `invalidateContext`, `referenceTaskContext`, `getTaskContextReferences`, `subscribeContext`) y las lecturas por la vista congelada `engine.contextStore` (`get`, `getVersion`, `getHistory`, `has`, `list`).
- **Ámbitos.** `scopeId` y `contextId` admiten hasta 60 caracteres sin `:`. Los identificadores de contexto `all` y `new` están reservados. La clave `context:<scopeId>:<contextId>` separa los ámbitos. Al rechazar un cambio de ámbito de una tarea, el motor solo identifica el ámbito anterior si el solicitante puede leer al menos una referencia previa.
- **Versionado.** Cada actualización exige `expectedVersion` y añade una instantánea con `previousVersionId`. El par ámbito y `versionId` identifica una versión. Hay una vigente en un elemento activo y ninguna en uno invalidado. Se permite referenciar una versión `superseded` existente en el mismo ámbito si el destino sigue activo y es legible. La invalidación conserva enlaces anteriores, historial y resultados, marca obsoletas las referencias de tareas y bloquea nuevas referencias y actualizaciones.
- **Permisos y confidencialidad:** política deny-by-default sobre `PermissionEngine` separada de tareas y agentes. Se distinguen `context.create`, `context.read`, `context.list`, `context.update` (propietario), `context.update-any` (otros sujetos), `context.invalidate` (propietario), `context.invalidate-any` (otros sujetos), `context.reference` y `event.subscribe` sobre `event:context`. Sin `context.read`, las respuestas de escritura se proyectan redactadas y `ContextVersionConflictError` oculta `currentVersion`. En `PermissionAuditLog`, tanto `scopeId` como `contextId` se anonimizan mediante referencias opacas HMAC por instancia.
- **Protección de datos y límites:** validación estricta de objetos planos sin accessors/claves prohibidas, clonado profundo inmutable, límites configurables (`maxContextEntries: 1000`, `maxContextVersionsPerEntry: 50`, `maxContextContentBytes: 32 KiB`, metadatos `8 KiB`) y rechazo previo al almacenamiento ante patrones conocidos de secretos o campos de credenciales (`apiKey`, `token`, `password`, etc.). Como límite conocido, la detección por patrones no sustituye el aislamiento de credenciales en el host ni detecta secretos opacos sin formato reconocible.
- **Visibilidad.** Las cuatro vistas de registros y las respuestas legibles comparten proyección. Se exige `task.read` para la tarea de origen y `context.read` para cada destino. Si se oculta un vínculo, también se omiten fuente libre, etiquetas y metadatos de procedencia. Los filtros se aplican después. Se conserva la atribución del productor del elemento legible. El título, el contenido y el motivo de invalidación pertenecen al propio elemento. El publicador debe evitar copiar allí datos restringidos.
- **Eventos.** Cada suscriptor requiere lectura del elemento. Se oculta el origen sin lectura de tarea y se omite por completo una referencia de tarea ilegible. El recuento incluye solo vínculos visibles de la versión emitida y se omite si no hay ninguno visible.
- **Errores.** Sin lectura ni permiso sobre terceros, actualizar o invalidar un elemento ajeno o ausente produce la misma denegación para la acción `-any`, con el recurso solicitado y la decisión de política. Se protegen tipo, mensaje y propiedades observables frente a ese oráculo. Las marcas de evaluación varían y no se garantiza tiempo constante.
- **Compromiso.** Se clonan y congelan datos planos, rechazando proxies y accesores antes de consultar colaboradores. El motor excluye escrituras de contexto anidadas durante la preparación. Tras validar permisos, respuesta, reloj e ID del evento, el almacén revalida la instantánea base y los límites. El cambio y el encolado se realizan en un tramo síncrono sin llamadas externas. Se libera la exclusión antes de entregar en orden. Un observador puede iniciar otra escritura. Una comprobación de entrega fallida o una excepción del observador solo afecta a esa entrega.

### 6.2 Telemetría interna y cobertura

**Fuentes.** Tras cada transición comprometida, `TaskEngine` registra el hito antes de entregar eventos. La invocación se mide después de los observadores de inicio, pues estos pueden cancelar la tarea. Se registra por separado la resolución o el rechazo de la promesa, incluso tras liberar manualmente una ejecución huérfana. Una respuesta tardía no vuelve a abrir el resultado ni le añade consumo. Los suscriptores reciben proyecciones y nunca alimentan el registro.

**Consultas.** Las tres devuelven instantáneas congeladas. Se conserva la denegación predeterminada y prevalece cualquier denegación explícita de los permisos requeridos. `PermissionAuditLog` registra las comprobaciones de entrada con sus referencias opacas habituales. Los filtros internos se evalúan sin crear una entrada por elemento descartado.

| Método de TaskEngine | Datos y permisos |
|---|---|
| `getTaskTelemetry(subject, taskId)` | Exige `telemetry.task` y `task.read` sobre la tarea y `result.read` sobre el resultado. Una tarea ausente o con asignación inaccesible devuelve `undefined`. Si hay asignación exige `telemetry.agent`, `agent.read` y `provider.read` en los recursos correspondientes. Solo incluye referencias con `context.read` y `telemetry.context` en el destino. |
| `getExecutionMetrics(subject, taskIds)` | Exige `telemetry.aggregate` sobre `system:execution`, `task.list` y `agent.list` sobre sus colecciones. Acepta hasta 256 IDs, elimina duplicados y aplica las mismas restricciones de tarea, resultado, agente y proveedor antes de agrupar tareas asignadas. Omite las ausentes y restringidas incluso al calcular cobertura. `completed` cuenta tareas terminales, incluidas fallidas y canceladas. |
| `getScopeTelemetry(subject, scopeId)` | Exige `telemetry.scope` y `context.list` sobre `context:<scopeId>:all`. Cuenta una publicación por elemento visible, una actualización por versión posterior y una invalidación por elemento invalidado. Cada elemento requiere `context.read` y `telemetry.context`. El límite es el de entradas del contexto. |

El almacén de contexto comprometido conserva los hechos necesarios. Las referencias únicas se proyectan por tarea (hasta 64) con ámbito, elemento, versión y fecha. No se copian orígenes, texto, metadatos ni identidad personal. La consulta en un observador ve el cambio ya confirmado. Se evita añadir colaboradores o escrituras al compromiso de ADR-030.

**Identidad y límites.** Hay una ejecución como máximo por tarea. La clave es el par tarea y fase (`created`, `queued`, `started`, `invoked`, `terminal`, `orphaned`, `settled`). Cada hito contiene fecha UTC, clase de actor y, si corresponde, motivo terminal cerrado. El orden de inserción prevalece sobre el de calendario. Una repetición idéntica no cambia nada. Ante contradicción se conserva el primer dato y se marca `conflict`. Los identificadores estructurales se validan y se excluyen patrones conocidos de credenciales.

`maxTelemetryTasks` admite 1–10 000 tareas, 1 000 por defecto. Hasta siete hitos e identidades por tarea y un intervalo derivado por ejecución. Los intervalos de consulta son temporales. Se conservan las primeras tareas sin expulsión hasta destruir el motor. Al saturarse, las siguientes conservan estado y resultados canónicos y carecen de historial temporal. No se publican contadores globales de descartes. Un error de captura no revierte el estado ni bloquea la entrega. `coverage` indica la integridad de los hitos retenidos. La falta de registro, un fallo o una invocación sin resolución dan `incomplete`. Los totales temporales requieren intervalos completos para toda la selección visible. Una selección vacía o con tareas sin intervalo da tiempos desconocidos. La disponibilidad de cada recurso se expresa por separado.

**Duraciones calculadas.** Los hitos de tarea usan el calendario UTC inyectable del registro, sujeto a las reglas de orden y respaldo del motor. Invocación, recuperación y resolución toman UTC del sistema. Solo se restan lecturas de `performance.now()` del mismo proceso, sustituibles en pruebas. Lecturas no finitas, negativas, regresivas o fuera del rango seguro invalidan la captura. No se corrige la suspensión de Windows ni se presupone que todo tiempo suspendido aparezca en el reloj. Los valores miden intervalos observados por el proceso.

- `lifetimeMs` va desde la creación al cierre lógico. `queueMs` mide desde el encolado al inicio o cancelación en cola. `executionMs` va de la invocación a la resolución observada, incluido el drenaje. La espera de una promesa no prueba el estado físico de un proceso externo.
- `summedExecutionMs` suma las ejecuciones, `elapsedExecutionMs` abarca del primer inicio al último fin e `occupiedMs` une los intervalos sin contar solapamientos ni huecos. Con intervalos sintéticos [0,10] y [5,15] dan 20, 15 y 15 respectivamente.
- `activityMs` permanece en `unknown`. Tampoco se deducen pausas, inactividad ni espera distinta de la cola. Una acción `operator` solo identifica la clase del actor. Las pruebas usan datos locales sintéticos. Ningún intervalo acredita trabajo humano.

**Recursos.** La asociación proviene de la tarea, el agente registrado y el proveedor seleccionado. Se valida la identidad de tarea y agente del resultado y se rechaza un `providerId` adicional contradictorio. `TaskResult.usage` admite solo `inputTokens` y `outputTokens` enteros seguros no negativos. Se suman por agente, con su único proveedor. El cero es válido. Ausencia o desbordamiento dan `unknown`. La instancia de `MockProvider` se reconoce por referencia débil interna, incluso con ID personalizado. `simulated` e `includesSimulations` señalan simulaciones. El resto del consumo es declarado, sin certificación externa. Los adaptadores de 0.6 deberán justificar la semántica de caché y razonamiento antes de sumar categorías, aportar fuentes para coste adicional confirmado (incluido cero) o estimado y distinguir cuota conocida, agotada y fecha de restablecimiento. Hoy coste y cuota siempre son `unknown`.

**Extensiones implementadas.** En 0.5-C-R (`src/core/efficiency.ts`) las referencias de contexto sustentan recomendaciones consultivas deterministas de reutilización sin atribuir ahorros no medidos. En 0.7 (`ControlCenterServer` y `CoreDataSource`) la interfaz local consume `TaskTelemetry` y `ExecutionMetrics` preservando cobertura y procedencia, mientras que la Edición Web Pública (`demo/`) ejecuta `BrowserWorkspaceEngine` sobre el núcleo real con `BrowserSimulatedProvider`.

<a id="comunicaciones-fiables"></a>

### 6.3 Comunicaciones fiables previstas para 0.6–0.8

Requisitos de diseño de [ADR-031](DECISIONS.md#adr-031). Hoy las operaciones del contexto son síncronas y locales. El motor carece de servidor de control, registro duradero de decisiones y recuperación tras reinicio.

#### Identidad y efectos en 0.6

| Concepto | Qué identifica |
|---|---|
| Request ID | Solicitud concreta de decisión, estable al volver a enviarla. |
| Message ID | Mensaje individual. Una retransmisión puede tener otro ID. |
| Operation ID | Efecto lógico pretendido, estable entre intentos y dispositivos. |
| Idempotency key | Reintentos equivalentes del mismo efecto dentro del ámbito y la identidad autorizada. Puede coincidir con Operation ID si la relación es unívoca. |
| Correlation ID | Relación entre solicitud, respuestas y eventos. Puede reutilizar el Request ID si basta. |
| Session ID | Sesión autenticada y revocable desde la que se actúa. |
| Execution ID | Ejecución concreta del trabajo, distinta de los intentos de transporte. |

Son responsabilidades conceptuales. Solo se crearán campos separados donde difiera su significado. Ningún ID aleatorio autentica al remitente.

1. Vincular la versión de solicitud a solicitante, operador autorizado, ámbito, tarea, agente, operación, parámetros canónicos, alcance permitido y vencimiento. Cambiar la operación exige otra solicitud y deja obsoleta la anterior. La aprobación queda limitada a esa acción y respeta permisos, sandbox y restricciones del proveedor.
2. Autenticar y revalidar sesión, sujeto, ámbito y permisos incluso para consultar una decisión previa. Rechazar mensajes alterados, de una sesión revocada o de otro ámbito. Para decidir, comprobar también vigencia, versión y que la tarea aún espera respuesta.
3. Resolver atómicamente la primera decisión válida sobre la versión pendiente, incluso con distintas claves o dispositivos. Registrar decisión, identidad, contenido normalizado y evento de forma coherente. Misma clave y contenido recuperan el resultado autorizado. Contenido distinto produce conflicto. Otra decisión incompatible recibe el estado real autorizado o un conflicto.
4. Antes de despachar, volver a validar la vinculación y consumir la autorización una sola vez mediante una transición atómica asociada a la operación. Una repetición nunca inicia otra ejecución. Revocar después del consumo no deshace efectos externos.
5. Acotar el registro por tamaño y tiempo en función de la vigencia y ventana de recuperación. Conservar evidencia de consumo mientras una solicitud pueda ser válida. Si falta capacidad, bloquear nuevas admisiones antes de perder esa evidencia. Tras purgar, rechazar identidades antiguas o desconocidas y exigir conciliación o una nueva decisión explícita. Una clave ausente por sí sola nunca habilita ejecutar.

Separar entrega, procesamiento, decisión, consumo, ejecución externa y confirmación del resultado. Si se corta la comunicación con un proveedor después del despacho, mantener el resultado incierto. Consultar su estado o reutilizar una clave solo con garantías compatibles y verificadas. Sin reconciliación fiable ni idempotencia del proveedor, detener el reintento automático y pedir revisión. La unicidad local de una decisión tiene un alcance menor que una garantía de ejecución exactamente una vez de extremo a extremo.

Entre agentes, los avisos informativos pueden admitir pérdidas según su uso. Las publicaciones de contexto requieren versión y procedencia. Las solicitudes de trabajo, autorizaciones y órdenes de ciclo de vida requieren control de efectos e idempotencia. Las respuestas a preguntas deben corresponder a una solicitud vigente. Duplicar un mensaje no crea dos tareas y una respuesta tardía nunca reemplaza un estado terminal. Disponer de un canal no concede permisos.

#### Confirmación y reconciliación en 0.7

| Plano | Estados previstos |
|---|---|
| Interfaz y envío | Pendiente, enviando, confirmación desconocida. |
| Decisión del motor | Pendiente, aceptada, rechazada, caducada, cancelada. |
| Ejecución | Sin iniciar, en cola, en curso, completada, fallida, cancelada, resultado desconocido. |

La interfaz solo mostrará una decisión definitiva tras validar una respuesta del servicio que identifique solicitud, versión, operación y estado comprometido. El envío, la recepción, un código HTTP genérico o una animación no bastan. Una aprobación puede seguir pendiente de ejecución.

Al perder conexión, marcar la copia local como antigua. Al volver, autenticar, comprobar permisos y consultar en el servicio las solicitudes pendientes, decisiones previas y operaciones inciertas. Reemplazar estados obsoletos con el estado vigente, sin ejecutar el historial del navegador. Si faltan pruebas fiables, mostrar la incertidumbre y bloquear efectos inseguros.

#### Fronteras de confianza y recuperación en 0.7–0.8

- **Navegador y dispositivo.** Tratar las entradas del panel como externas. Autenticar al operador incluso en localhost, usar sesiones revocables con caducidad, custodiar credenciales y separar la demo pública, sin conexiones ni credenciales de instalaciones privadas.
- **Servicio local.** Funcionar sin Internet. Escuchar por defecto solo en loopback IPv4/IPv6 (`127.0.0.1`, `::1`). Evitar `0.0.0.0`, `::`, UPnP y apertura automática de puertos. Validar Host y Origin, restringir CORS, proteger frente a CSRF cuando corresponda y rechazar sitios no autorizados. Validar entradas, limitar frecuencia y auditar decisiones sin secretos.
- **Transporte remoto.** Evaluar VPN privada, túnel autenticado, intermediario seguro o conexión cifrada entre dispositivos autorizados. Exigir cifrado y autenticación estándar al salir del equipo, por ejemplo TLS con verificación de certificados. Excluir criptografía propia y autorizaciones o credenciales en claro. La VPN no sustituye la autenticación ni la autorización de UAO. No se ha elegido proveedor.
- **Orquestador, agentes y adaptadores.** El servicio traduce una sesión validada a un sujeto de confianza. El núcleo comprueba cada operación y su vigencia. El agente propone acciones, el adaptador limita el despacho a las aprobadas y el proveedor solo acredita lo que permite verificar su contrato.
- **Reinicio.** Antes de permitir efectos remotos recuperables, adelantar a 0.8 el registro duradero mínimo de identidades, decisiones, consumo, resultados conocidos o inciertos y eventos asociados, con retención y recuperación coherentes. Si al arrancar no se puede distinguir entre pendiente, despachado y consumido, bloquear la recuperación automática. Sin ese registro las garantías se limitan al proceso y los efectos remotos quedan deshabilitados. SQLite y la persistencia general siguen en Post-MVP.

#### Casos de aceptación pendientes

| Fallo que se deberá simular | Resultado exigido |
|---|---|
| El envío se pierde antes de llegar | Mostrar confirmación desconocida, consultar y reenviar la misma solicitud solo si sigue pendiente y vigente. |
| Se pierde la respuesta después del compromiso | Recuperar la decisión original sin repetir el efecto ni crear otra operación. |
| Mensajes duplicados, retrasados o fuera de orden | Deduplicar por operación, comprobar versión y conservar el estado terminal. |
| Desconexión durante el trabajo, pérdida de Internet, cambio de red móvil o suspensión de Windows | Separar conexión y ejecución. Revalidar caducidad y consultar el resultado al volver. |
| Cierre y reapertura del navegador o reconexión con datos antiguos | Distinguir la copia antigua del estado autorizado recuperado y descartar órdenes obsoletas. |
| Reinicio del ordenador o servicio UAO durante el despacho | Recuperar el consumo registrado o bloquear la repetición si hay incertidumbre. |
| Agente detenido, autorización tardía, sesión revocada o parámetros modificados | Rechazar la decisión sin generar efectos. |
| Aceptación desde el móvil y rechazo desde el ordenador | Una decisión comprometida, un único consumo posible y respuesta coherente al segundo dispositivo. |

El transporte futuro distinguirá mensaje enviado, recibido, solicitud validada, decisión comprometida, retransmisión, duplicado descartado, operación iniciada, completada y resultado incierto. Solo se registrarán hechos observables cuando existan sus fuentes. Una retransmisión no suma trabajo ni vuelve a contabilizar tokens. UAO no genera actividad ni heartbeats artificiales.

## 7. Evolución

- **Seguridad primero:** cerrar autorización de lecturas, auditoría en memoria y timeouts de ejecución antes de abrir adaptadores reales o dashboard.
- **Eficiencia por token:** introducir contexto compartido en sesión y detección de trabajo redundante en memoria antes de considerar persistencia en disco.
- **Proveedores:** un adaptador por proveedor, sin lógica compartida implícita; `MockProvider` está disponible desde la Fase 0.3 y los primeros adaptadores reales del MVP serán Codex CLI y Antigravity CLI con autorización expresa.
- **Permisos:** deny-by-default en acciones externas y mutaciones internas.
- **Dashboard y demo:** consumidor de eventos y frontera controlada sobre el núcleo, nunca fuente de verdad; la demo pública funcionará a coste 0 € sin secretos en cliente.
- **Post-MVP:** persistencia SQLite, servidor MCP, concurrencia avanzada y proveedores adicionales (OpenCode, FreeLLMAPI y otros) quedan para fases posteriores al 31 de diciembre de 2026.

## 8. Separación entre Edición Web Pública (`0.8.0` – `1.0.0`) y entorno local

- **Núcleo compartido sin duplicación:** `dashboard/scripts/build-demo.mjs` empaqueta los módulos compilados de `dist/core/` y `dist/browser/` sustituyendo únicamente `core/platform.js` por `core/platform.browser.js`. Los directorios `src/providers/` y `src/control-center/` nunca entran en el bundle público.
- **Protección de auditoría y semántica honesta en cliente:** en navegador `PermissionAuditLog` utiliza `crypto.getRandomValues` (fail-closed) y RFC 2104 HMAC-SHA256 sobre UTF-8 (incluida normalización de sustitutos UTF-16 desapareados a `U+FFFD`) para generar exactamente los mismos identificadores opacos por instancia que `node:crypto` en Node.js. `PermissionEngine` ejecuta las reglas reales de políticas sobre la sesión en memoria del navegador, documentándose explícitamente como modelo funcional en cliente y no como frontera de seguridad frente a quien controla su propio navegador. La única diferencia explícita de plataforma en validación estructural es `platformIsProxy`, que devuelve `false` en navegador al no existir primitiva nativa en ECMAScript (preservando `node:util/types.isProxy` en Node.js y manteniendo intactas en ambos entornos las validaciones de objeto plano, prototipo, accesores, símbolos, ciclos y profundidad).
- **Límites y pendientes actuales:** la licencia open source definitiva (`Apache-2.0`) y los metadatos de `package.json` (`1.0.0`, `private: true`) quedaron cerrados en [ADR-050](DECISIONS.md#adr-050) (reemplazando [ADR-007](DECISIONS.md#adr-007)). El repositorio público y GitHub Pages (`https://dipargu.github.io/universal-agent-orchestrator/`) están desplegados y verificados; permanecen pendientes `CodexProvider` (`0.6-C`), la bandeja local de intervención humana, el acceso remoto `UAO Remote Control` y los elementos Post-MVP (persistencia/SQLite, MCP, scheduler avanzado). El `dev-runner` interno permanece aparcado. Véase la [hoja de ruta](ROADMAP.md).

### Formato uao-workspace v1

La edición pública guarda un único documento JSON en UTF-8 de hasta 1 MiB. El archivo admite los campos obligatorios siguientes y un objeto opcional aditivo `view` de presentación introducido en `0.9.1` (retrocompatible con archivos v1 previos sin `view`).

| Campo | Contrato |
|---|---|
| `format`, `version` | `"uao-workspace"` y el número `1` |
| `preset`, `guideHidden`, `zoom` | `example` o `empty`, booleano y número de `0,1` a `2,5` con hasta dos decimales (superconjunto compatible con `0,6`–`1,8`) |
| `agents` | Lista ordenada de 1 a 8 objetos con `id`, `name`, `role`, `icon`, `contextWriteAllowed` booleano y coordenadas enteras de mundo `x`, `y` en `[-50000, 50000]` (incluidas coordenadas negativas). Primero el orquestador fijo. Los miembros predefinidos conservan identidad, orden relativo y permisos. Los personalizados son trabajadores con los iconos `code`, `design`, `database` o `check`. El rol visible de solo lectura incluye el sufijo ` · read-only context`. |
| `routes` | Hasta 56 cadenas únicas `origen->destino` entre agentes distintos existentes. Se exigen ambos sentidos con el orquestador. Las demás direcciones ausentes quedan denegadas. |
| `contexts` | Lista del ámbito fijo `workspace`. Cada entrada tiene `id`, `kind` del contrato del núcleo, `invalidated` booleano y `versions` con 1 a 50 objetos de texto `{title, text}` en orden consecutivo desde v1. Máximo de 1.000 versiones y 1.000 KiB de JSON compacto de contexto en total. |
| `view` *(opcional, 0.9.1+)* | Objeto de preferencias puramente visuales con lista cerrada de claves: `orientation` (`"lr"` o `"tb"`), `camera` (`{ x, y }` finitos en `[-60000, 60000]`) y `layouts` (mapas opcionales independientes por orientación `"lr"` / `"tb"` con posiciones enteras válidas para agentes existentes). Nunca contiene tareas, borradores, permisos sin aplicar ni métricas de sesión. |

`dashboard/src/workspace-file.js` proyecta únicamente estos campos y construye un `BrowserWorkspaceEngine` aislado. Registra agentes mediante la API del adaptador, comprueba los identificadores derivados del nombre y sus sufijos, aplica las rutas y reproduce publicaciones y actualizaciones con la versión esperada. Invalida al final cuando corresponde. El operador local es el propietario nuevo. El motor registra las operaciones de reconstrucción de esta sesión. El archivo carece de autoridad para identificar sujetos, restaurar privilegios del host, elegir proveedores o atribuir eventos anteriores.

`workspace-storage.js` antepone al JSON local una revisión UUID y un salto de línea en la clave `uao.public.workspace`. Bajo un Web Lock exclusivo compara el registro actual con la base leída antes de sustituirlo mediante un solo `setItem`. Los eventos `storage` y `pageshow` permiten avisar antes del siguiente intento. Las ediciones pendientes se agrupan y la posición se guarda al soltar el nodo. Sin bloqueo seguro se mantiene la exportación manual. El diálogo de `workspace-menu.js` exige confirmación para sustituir el espacio y el controlador impide el reemplazo durante una ejecución.

### Disposición acoplable y cámara del grafo en la edición web (`0.9.0` – `0.9.2`)

`dock-layout-model.js` define el modelo acotado de estado de disposición acoplable (zonas `left`, `right`, `bottom`, grupos de pestañas, proporciones internas, dimensiones preferidas y preferencias recordadas por panel), el calculador responsivo no destructivo (`computeEffectiveZoneLayout`) y la persistencia validada independiente bajo la clave local `uao.public.workspace.layout.v1` (`format: "uao-layout"`, `version: 1`, separada del documento portable `uao-workspace` v1 y libre de tareas, contexto o selecciones). `dock-interactions.js` gestiona el arrastre con umbral, vistas previas de inserción/división, cancelación determinista y divisores redimensionables por puntero y teclado sin disparar gestos en el grafo ni escrituras síncronas durante el movimiento. `workspace-layout.js` monta los contenedores persistentes de los 8 paneles sin destruir ni recrear su DOM al moverlos o cambiar de pestaña. `graph-layout.js` concentra la matemática de cámara independiente (`worldToScreen`, `screenToWorld`, zoom anclado al puntero, encuadre y restablecimiento) y el algoritmo de disposición jerárquica (`lr` por defecto, `tb` alternativo) estrictamente separado de los permisos de comunicación y de la delegación en tiempo de ejecución. `GraphView` proyecta el `viewBox` del SVG en función de `viewport / camera.zoom` para evitar el encogimiento inverso ante cambios de panel, redimensionado de divisores o zoom del navegador. Véanse [ADR-045](DECISIONS.md#adr-045), [ADR-046](DECISIONS.md#adr-046) y [ADR-047](DECISIONS.md#adr-047).
