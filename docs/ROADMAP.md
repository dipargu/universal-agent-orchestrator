# Roadmap

## Objetivo del MVP (Hack Club Clanker)

Publicar un **MVP funcional, de código abierto y con demo web pública antes del 31 de diciembre de 2026**, con un presupuesto adicional de **0 €**.

**Diferenciador central:** Universal Agent Orchestrator (UAO) maximiza la **calidad del desarrollo por token consumido**, no la cantidad de agentes ejecutándose en paralelo.

## Reglas y metodología permanente

- Cada fase requiere autorización explícita antes de comenzar.
- No se avanza con `build`, `typecheck` o `test` en rojo.
- No se inventan funcionalidades implementadas ni métricas.
- **Ejecutores intercambiables:** Codex y Antigravity CLI detrás del mismo contrato `Provider`.
- **Un ejecutor por defecto:** delegar únicamente cuando aporte valor demostrable.
- **Razonamiento proporcionado:** nivel `Medium` por defecto; `High` solo para tareas complejas.
- **Reutilización de contexto y caché:** evitar lecturas e investigaciones duplicadas.
- **Eficiencia sin sacrificar calidad** y **0 €** de presupuesto adicional.
- La configuración histórica de OpenCode (`opencode.jsonc`) se conserva intacta como referencia y no se elimina ni se modifica sin autorización.

---

## Fases completadas

### Fase 0.1 — Fundación (completada)

- TypeScript estricto, ESM y scripts npm portables (Linux/Windows).
- Contratos type-only: `Task`, `Agent`, `Provider`, `TaskResult` y `Event`.
- Pruebas de estructura y contratos con `node:test`.
- Cero dependencias de runtime.

### Fase 0.2 — Motor de tareas en memoria (completada)

- Registros en memoria de tareas, agentes y proveedores con protección frente a mutaciones.
- Máquina de estados explícita y estados terminales inmutables (`pending → queued → running → succeeded/failed/cancelled`).
- `TaskEngine` con una ejecución simultánea por instancia, cancelación cooperativa (`AbortSignal`) y eventos de ciclo de vida con observadores aislados.

### Fase 0.3 — MockProvider reutilizable (completada)

- `MockProvider` determinista, configurable y offline (éxito, fallo, excepción, retrasos, cancelación cooperativa y respuestas tardías).
- Reloj inyectable y registro congelado de invocaciones para pruebas reproducibles.

### Fase 0.4-A — Permisos y enforcement (completada — commit `e030ee9`)

- Contratos `Subject`, `Action`, `Resource`, `Effect`, `Policy` y `PermissionDecision`.
- `PermissionEngine` determinista, síncrono, deny-by-default y con precedencia de `deny` sobre `allow` (ADR-018).
- Encapsulación de registros mutables, vistas congeladas de solo lectura y frontera central de autorización en `TaskEngine` sin administrador implícito (ADR-019).
- Validado en Windows con `npm run build`, `npm run typecheck` y 80 comprobaciones satisfactorias.

---

## Imprescindible para el MVP (objetivo: antes del 31 de diciembre de 2026)

### Fase 0.4-B — Correcciones de seguridad pendientes *(completada: 0.4-B1, 0.4-B2, 0.4-B3, 0.4-B4, 0.4-B5 y 0.4-B6)*

**Objetivo:** cerrar las brechas de seguridad conocidas antes de conectar adaptadores reales o exponer una interfaz web.

Completado en **Fase 0.4-B1 — Endurecimiento de fronteras del núcleo** (ADR-021):

- P-04: protección de normalización de resultados de proveedor para impedir tareas atascadas en `running`.
- P-01: endurecimiento de `cloneImmutable` frente a claves peligrosas, getters, referencias circulares, valores no planos y profundidad excesiva.
- P-06: validación en runtime de identificadores, `metadata`, `usage` y objetos en fronteras del núcleo y `MockProvider`.
- P-16: validación de `clock`, `idGenerator`, fechas ISO UTC reales y coherencia temporal no decreciente.
- Corrección del descubrimiento de tests para excluir `tests/support/`.

Completado en **Fase 0.4-B2 — Autorización de lecturas y auditoría de permisos** (ADR-022):

- Protección deny-by-default mediante `PermissionEngine` en `getTask`, `getResult`, vistas de registros (`taskRegistry`, `agentRegistry`, `providerRegistry`) y suscripción a eventos (`subscribe`).
- Prevención de oráculos de existencia y filtrado por elemento/evento en enumeraciones y suscripciones; `providerRegistry` expone resúmenes congelados (`ProviderSummary`) sin `execute`.
- Endurecimiento de la frontera de confianza de `Subject` (propiedades permitidas, coherencia `kind`/`id`/`agentId` e inmutabilidad en suscripciones).
- Registro de auditoría en memoria (`TaskEngine.auditLog`), acotado (FIFO configurable), de solo lectura y protegido por `audit.read`, registrando decisiones `allow`/`deny` sin secretos ni contenido sensible.

Completado en **Fase 0.4-B3 — Timeouts y estabilidad del núcleo** (ADR-023):

- Timeout configurable y validado en `TaskEngine` (`executionTimeoutMs` y `StartTaskOptions.timeoutMs`), con limpieza determinista de temporizadores y diferenciación explícita entre timeout (`execution_timeout`), cancelación y fallos del proveedor.
- Separación entre finalización lógica y detención efectiva (`phase: "idle" | "running" | "draining"` vía `getExecutionState`), retención segura de capacidad si el proveedor ignora `AbortSignal`, descarte de resultados tardíos y recuperación explícita autorizada (`recoverExecutionSlot` con seguimiento de ejecuciones huérfanas).
- Respaldo monotónico de `clock` y de identificadores de eventos durante ejecuciones activas para evitar tareas atascadas en `running`.
- Módulo centralizado de redacción de secretos conocidos y límites de tamaño para salidas y mensajes de error (`src/core/sanitization.ts`).

Completado en **Fases 0.4-B4 a 0.4-B6 — Remediación de seguridad tras revisión independiente de Codex** (ADR-024):

- Separación de permisos de operación y lectura en las respuestas de `queueTask`, `cancelTask` y `startTask`: si el sujeto carece de `task.read` o `result.read`, las respuestas se devuelven congeladas con los campos confidenciales redactados (preservando invariantes de contrato y conservando los datos completos internamente para lectores autorizados).
- Confidencialidad en errores y operaciones relacionadas: `EngineBusyError`, `InvalidTaskTransitionError`, `UnknownAgentError`, `AgentDisabledError`, `UnknownProviderError` e `InvalidExecutionRecoveryError` omiten identificadores o estados confidenciales cuando el sujeto no tiene permiso de lectura correspondiente; `getExecutionState`, `recoverExecutionSlot` y `subscribe` aplican la misma política consistente.
- Identidad de recurso consistente durante autorización y registro: `registerProvider` lee `id` una sola vez sin invocar getters (propios ni heredados en prototipo) y pasa el identificador verificado a `ProviderRegistry`, que congela su `ProviderSummary` frente a mutaciones posteriores; `registerAgent` y `createTask` aplican la misma instantánea de lectura única frente a TOCTOU con `Proxy`.
- Minimización de auditoría mediante campos y categorías seguras predefinidas (`AuditActionCategory` y `AuditResourceScope` determinado explícitamente por operación para evitar colisiones con `"all"`, `"new"` y singletons), validación estricta de decisiones y sustitución de identificadores potencialmente sensibles (`subjectId`, `resource.id` de entidad y `policyId`) por referencias opacas efímeras por instancia sin depender de patrones de secretos conocidos (0.4-B5 y 0.4-B6).

**Criterio de salida:** cumplido (`build`, `typecheck` y 129 pruebas en verde). Siguiente fase planificada (requiere autorización explícita): **Fase 0.5**.

> `tools/dev-runner/` sigue siendo una herramienta interna separada del producto, sin dependencias de runtime. ADR-026 recoge B01–B09 y H01–H09. Hay 58 pruebas locales del runner y 129 del núcleo. El piloto supervisado sigue pendiente de revisión independiente, autorización y evidencia de cuota y gasto. El cambio automático de proveedor permanece deshabilitado. Las fases 0.5 y 0.6 siguen sin iniciar.

### Fase 0.5 — Contexto compartido y detección de trabajo redundante

**Objetivo:** materializar la propuesta de valor de UAO (calidad por token consumido) dentro del núcleo.

Entregables:

- Contexto compartido en sesión entre tareas y agentes: artefactos, resúmenes y caché inmutable de resultados/lecturas con límites explícitos.
- Detección determinista de trabajo redundante (tareas equivalentes o lecturas/investigaciones repetidas sobre el mismo objetivo) para reutilizar resultados en lugar de re-ejecutar.
- Recolección de métricas reales por tarea y agente a partir de `TokenUsage` y eventos del motor (duración, tokens reportados, aciertos de caché y ejecuciones evitadas), sin métricas simuladas ni inventadas.

**Criterio de salida:** pruebas que verifiquen reutilización de contexto, detección de redundancia y cálculo determinista de métricas reales.

### Fase 0.6 — Integración de Codex y Antigravity CLI

**Objetivo:** conectar dos ejecutores reales intercambiables sin acoplar el núcleo a ninguna CLI concreta.

Entregables:

- Adaptador `CodexProvider` implementando `Provider` sobre Codex CLI.
- Adaptador `AntigravityProvider` implementando `Provider` sobre Antigravity CLI.
- Reglas de ejecución con un único ejecutor por defecto y delegación explícita solo cuando aporte valor, respetando niveles de razonamiento (`Medium` habitual, `High` para tareas complejas).
- Manejo de cancelación, timeout, parseo seguro de salida y aislamiento de errores/secretos.
- Pruebas unitarias e integración sin coste mediante dobles de proceso, más guía de verificación local en Windows/Linux.

**Criterio de salida:** ambos adaptadores pasan la suite de pruebas de contrato de `Provider` y permiten ejecutar el mismo flujo de tareas intercambiando ejecutor sin tocar el núcleo.

### Fase 0.7 — Dashboard visual interactivo y demo web pública

**Objetivo:** ofrecer una experiencia visual clara y una demo pública navegable a coste 0 €.

Entregables:

- Dashboard web interactivo conectado al flujo de eventos del motor: grafo de agentes y tareas, estado en tiempo real, decisiones de permiso, contexto compartido y métricas de consumo/ahorro de tokens.
- Demo web pública operativa y reproducible con 0 € de infraestructura (escenarios interactivos en vivo sobre `MockProvider` y trazas reales exportadas, sin exponer claves ni requerir backend de pago).
- Identidad visual ligera y coherente (marca/icono, paleta, tipografía y capturas reales de la demo).

**Criterio de salida:** demo web pública accesible por URL, interactiva, fiel al comportamiento real del motor y verificada antes de la entrega.

> **Avance parcial en rama `feature/dashboard-design` (Fase 0.7 sigue planificada):** se ha implementado la interfaz oficial reutilizable (`dashboard/`), la demostración local autónoma (`demo/`) y su especificación (`docs/DASHBOARD.md`, ADR-027) operando sobre `SimulatedDataSource`. La Fase 0.7 **no está completada** hasta conectar el dashboard al motor real (`TaskEngine` / `PermissionEngine`), incorporar métricas reales de Fase 0.5 y publicar la demo verificada.

### Fase 0.8 / 1.0-MVP — Lanzamiento Open Source para Hack Club Clanker

**Objetivo:** dejar el repositorio listo para evaluación pública y uso externo antes del 31 de diciembre de 2026.

Entregables:

- Selección de licencia open source (cerrar ADR-007) y limpieza de metadatos del paquete.
- Revisión final de `README.md` con enlace a la demo pública, capturas reales y guía de inicio rápido.
- Guía breve de instalación local y operación segura para Codex y Antigravity CLI.

**Criterio de salida:** repositorio público con licencia definida, demo web en línea, documentación alineada con el código y `build`/`typecheck`/`test` en verde.

---

## Futuro (Post-MVP — fuera del alcance del 31 de diciembre de 2026)

Funcionalidades valiosas que se postergan deliberadamente para no poner en riesgo el MVP:

- **Persistencia en disco / SQLite:** almacenamiento duradero de tareas, resultados, contexto, auditoría y recuperación tras reinicio.
- **Servidor MCP:** exposición oficial de operaciones del núcleo mediante Model Context Protocol.
- **Concurrencia y scheduler avanzado:** ejecución simultánea configurable, prioridades dinámicas y cola persistente.
- **Orquestador automático:** selección adaptativa de ejecutor y nivel de razonamiento basada en historial real.
- **Proveedores adicionales:** activación de OpenCode como adaptador de `Provider`, FreeLLMAPI e integraciones oficiales con APIs de ChatGPT y Gemini.
- **Ampliaciones de seguridad avanzadas:** resto de elementos de PA-3 a PA-6 no imprescindibles para el MVP (auditoría persistente firmada, sandboxing avanzado).
- **Empaquetado y distribución:** publicación en npm, binarios/instaladores y gobernanza comunitaria extendida.
