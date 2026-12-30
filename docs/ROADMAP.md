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
- **Validación automatizada y auditorías por hito:** validación automatizada obligatoria tras cada implementación; auditorías independientes reservadas para hitos mayores; sin LLM Council para el MVP.
- **Versionado flexible previo al lanzamiento:** versiones pre-lanzamiento (`0.x.y`) ajustadas al trabajo y al tiempo restantes; la versión **`1.0.0`** queda reservada para la entrega final de Hack Club Clanker.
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

**Criterio de salida:** cumplido (`build`, `typecheck` y 129 pruebas en verde).

> `tools/dev-runner/` permanece temporalmente aparcado y separado del producto, sin dependencias de runtime. ADR-026 recoge B01–B09 y H01–H09. Conserva 58 pruebas históricas locales, que no constituyen validación nativa en Windows. Su ejecución real no está aprobada.

### Fase 0.5 — Contexto compartido, telemetría y detección de trabajo redundante

**Objetivo:** materializar la propuesta de valor de UAO (calidad por token consumido) dentro del núcleo.

**0.5-A — Contexto compartido y compatibilidad nativa con Windows**. Implementación registrada en ADR-028. La [revisión posterior](DECISIONS.md#adr-029) dio **NO-GO** por siete fallos de confidencialidad e integridad.

- Compatibilidad nativa con Windows verificada (`npm run build`, `npm run typecheck`, `npm test`, `node dashboard/scripts/build-demo.mjs` y `node --test dashboard/tests/dashboard.test.js` en verde) con normalización determinista LF en `build-demo.mjs` y `.gitattributes` acotado a `dashboard/**` y `demo/**` (17 pruebas del dashboard en 6 suites).
- Contratos puros de contexto compartido en `src/contracts/context.ts` (`ContextKind` con 9 categorías compactas, `ContextContent` discriminado `text`/`structured`/`reference`, `ContextReference`, `ContextProvenance`, `ContextRecord` y `TaskContextReferenceStatus`).
- Almacén en memoria encapsulado (`SharedContextStore`), vista congelada (`TaskEngine.contextStore`), ámbitos (`scopeId`), control de versiones (`expectedVersion`), invalidación, detección de patrones conocidos de secretos y límites configurables.
- Integración con `PermissionEngine`, `PermissionAuditLog` (referencias opacas por instancia para `scopeId`/`contextId`) y eventos estructurales filtrados (`context.created`, `context.updated`, `context.invalidated`, `context.referenced`), más vinculación determinista de tareas a versiones concretas (`referenceTaskContext`, `getTaskContextReferences`) con detección de obsolescencia (`stale`).
- Validado en Windows con **141 pruebas del núcleo** en 35 suites (preservando las 129 previas + 12 pruebas nuevas en 6 suites).

**0.5-A-R — Remediación del contexto compartido**. La revisión independiente de Carbon aprobó las correcciones de [ADR-030](DECISIONS.md#adr-030) y desbloqueó 0.5-B. El cierre y los hallazgos aplazados constan en [ADR-032](DECISIONS.md#adr-032).

- Filtrar procedencia, vínculos y errores. Impedir reentrada durante la preparación, conservar versiones únicas y rechazar enlaces nuevos a destinos invalidados.
- Comprometer el cambio y su evento en memoria antes de notificar. Las 25 regresiones añadidas elevan el total a 166 pruebas del núcleo en 36 suites. Las 17 del dashboard se conservan.

**0.5-B — Telemetría, consumo y eficiencia**. Implementada en memoria y aprobada por la revisión independiente de Neon ([ADR-033](DECISIONS.md#adr-033)).

- Duraciones y consumo declarado por tarea y agente. Publicaciones, actualizaciones e invalidaciones por ámbito y referencias por tarea. La proyección aplica permisos antes de agregar.
- La duración y la ocupación tienen cobertura explícita. El consumo simulado queda identificado. La actividad efectiva, el coste y la cuota siguen sin fuente. El dashboard seguirá simulado hasta 0.7.
- Los futuros reintentos de transporte y decisiones remotas se distinguirán de las operaciones y del consumo conforme a ADR-031.

**0.5-C — Detección de trabajo redundante**. Motor consultivo con GO independiente de Neon ([ADR-033](DECISIONS.md#adr-033)); remediación **0.5-C-R** aprobada y defecto residual de `#stillValid` corregido con regresiones ([ADR-034](DECISIONS.md#adr-034), [ADR-035](DECISIONS.md#adr-035)). La aplicación automática de decisiones queda aplazada. Las ideas futuras viven en [BACKLOG.md](BACKLOG.md).

- Detección determinista de trabajo redundante (tareas equivalentes, contexto duplicado o lecturas/investigaciones repetidas sobre el mismo objetivo) apoyada en `scopeId`, `kind`, `tags`, `provenance` y referencias de versión para reutilizar resultados en lugar de re-ejecutar.
- Registrar decisiones comprobables de reutilización u omisión sobre la telemetría de 0.5-B. Una operación omitida por sí sola no cuantifica un ahorro de tokens.

La salida de 0.5 exige verificar el aislamiento y la integridad del contexto, la medición reproducible y la detección de redundancias, en ese orden.

### Fase 0.6 — Integración de agentes reales e intervención humana

**Objetivo:** conectar ejecutores reales intercambiables detrás del contrato `Provider` sin acoplar el núcleo a ninguna CLI concreta ([ADR-035](DECISIONS.md#adr-035)).

Secuencia propuesta (cada subfase requiere autorización expresa del propietario):

- **0.6-A — Arquitectura de integración real y cierre del defecto residual de eficiencia *(completada — ADR-035)***: corrección en `#stillValid`, matriz de compatibilidad documentada/local, comparación SDK frente a cliente ACP mínimo y confirmación de suficiencia del contrato `Provider` sin cambios. Sin inferencia real ni nuevas dependencias.
- **0.6-B — Primer adaptador real (`AcpProvider` mínimo + preset `agy acp`) *(completada y verificada; primer smoke test en vivo aprobado en WSL2 aislado — ADR-036)***: cliente ACP stdio mínimo sin dependencias externas, manejo fail-closed de permisos, cancelación con cierre confirmado de procesos, procedencia explícita de adaptadores (B-03), pruebas offline con doble de subproceso Node.js y primer smoke test en vivo de Antigravity ejecutado bajo el usuario aislado de WSL2 `uaosmoke` (`/home/uaosmoke/uao-smoke`, `/usr/local/bin/agy`): respuesta exacta `UAO_ACP_OK`, duración `8230.9928 ms`, finalización normal, cierre confirmado del hijo directo, cero procesos residuales y limpieza del directorio temporal; tokens, coste y cuota siguen `unknown`. La ejecución en vivo con herramientas y la ejecución nativa en Windows 10 siguen bloqueadas por aislamiento insuficiente.
- **0.6-C — `CodexProvider` (`codex app-server`) y contratos de intervención humana**: adaptador específico sobre `codex app-server --stdio` y contratos de solicitudes de aprobación con identidad estable y consumo atómico ([ADR-031](DECISIONS.md#adr-031), base para **UAO Remote Control** sin abrir acceso remoto ni servidores de red todavía).
- **0.6-D — Compatibilidad ACP adicional (opcional en 0.6+)**: validar configuraciones de `opencode acp` y, cuando esté instalado, `copilot --acp` sobre el mismo `AcpProvider`, más guía de verificación local en Windows/Linux.

**Criterio de salida:** los adaptadores reales pasan la suite de pruebas de contrato de `Provider` con dobles de proceso y permiten ejecutar el mismo flujo de tareas intercambiando ejecutor sin tocar el núcleo.

### Fase 0.7 — Dashboard visual interactivo y demo web pública

**Objetivo:** ofrecer una experiencia visual clara y una demo pública navegable a coste 0 €.

Entregables:

- Dashboard web interactivo conectado al flujo de eventos del motor: grafo de agentes y tareas, estado en tiempo real, decisiones de permiso, contexto compartido y métricas de consumo/ahorro de tokens.
- Bandeja local de solicitudes de intervención humana en el dashboard para consultar propósito/alcance, responder preguntas y registrar decisiones de aprobación o rechazo desde la interfaz local (preparación de **UAO Remote Control**, manteniendo el panel operativo separado de la demo pública).
- Confirmar solo decisiones comprometidas, reconciliar la interfaz con el motor y proteger el acceso local desde el navegador. Validar los [escenarios de comunicación](ARCHITECTURE.md#comunicaciones-fiables) aplicables sin depender del acceso remoto.
- Demo web pública operativa y reproducible con 0 € de infraestructura (escenarios interactivos en vivo sobre `MockProvider` y trazas reales exportadas, sin exponer claves ni requerir backend de pago).
- Identidad visual ligera y coherente (marca/icono, paleta, tipografía y capturas reales de la demo).

**Criterio de salida:** demo web pública accesible por URL, interactiva, fiel al comportamiento real del motor y verificada antes de la entrega.

> **Avance verificado hasta la preparación de `1.0.0` (versionado pre-lanzamiento flexible; `1.0.0` reservada para la entrega final de Clanker, pendiente de publicación autorizada):**
> - **`0.7.2` (Control Center local y puente WSL2 offline):** servidor loopback conectado a `TaskEngine` y `PermissionEngine` con separación `DEMO` / `LOCAL` / `LIVE` ([ADR-037](DECISIONS.md#adr-037)) y puente restringido Windows-a-WSL2 (`AntigravityWslSmokeProvider`) con contención B1–B4 ([ADR-038](DECISIONS.md#adr-038)).
> - **`0.8.0` (Edición Web Pública Funcional — prioritaria para Hack Club Clanker):** implementación completa del núcleo auténtico de UAO en navegador (`src/core/platform.browser.ts`, `src/browser/`, `dashboard/src/web-workbench.js` y `demo/` estático con rutas relativas `./` para `/universal-agent-orchestrator/`), permitiendo a cualquier visitante gestionar agentes, crear/ejecutar/cancelar tareas, editar permisos dirigidos evaluados por `PermissionEngine`, publicar/versionar/invalidar contexto compartido, observar detección consultiva de redundancia y revisar telemetría/auditoría real en el navegador sin instalación, terminal, claves API ni backend ([ADR-039](DECISIONS.md#adr-039)).
> - **`0.8.1` (Estabilización de la Edición Web Pública):** alineación de pruebas offline del puente WSL2 con la liquidación conservadora B1 (distinguiendo `execution_timeout` lógico de `TaskEngine` frente al `errorCode` diagnóstico del proveedor), paridad UTF-8/sustitutos en `platform.browser.ts`, cancelación inmediata de entregas en tránsito al revocar permisos en `BrowserWorkbenchApp`, semántica explícita de permisos en cliente y validación integral (`255/255` pruebas en `npm test`, `21/21` pruebas de dashboard y aceptación funcional en Google Chrome headless bajo `/universal-agent-orchestrator/`) ([ADR-040](DECISIONS.md#adr-040)).
> - **`0.8.2` (Usabilidad y primera experiencia en la Edición Web Pública):** guía interactiva descartable con dos puntos de inicio (*Try example workflow* y *Start from scratch*) y secuencia guiada de 5 acciones reales, divulgación progresiva de opciones avanzadas/métricas/auditoría, preajustes legibles de dirección de conexiones (*Can send*, *Can receive*, *Both directions*, *No connection*) accesibles desde el agente o la conexión, edición versionada en línea de contexto compartido, duplicación directa de tareas con explicaciones en inglés claro de recomendaciones consultivas de redundancia y verificación interactiva en Chromium en escritorio (`1440×900`) y pantalla reducida (`760×900`) sin desbordamiento ni recortes ([ADR-041](DECISIONS.md#adr-041)). Pendientes para publicación: definición de licencia open source (ADR-007), actualización autorizada de metadatos de paquete y habilitación explícita de GitHub Pages.
> - **`0.8.3` (Guía interactiva y usabilidad contextual)**. Ambos recorridos ofrecen cinco pasos revisables y localización de controles. El último comprueba la duplicación de una tarea completada con contexto y la recomendación de la copia. Incluye ayuda táctil y de teclado, errores con recuperación y alineación con Mayús. Verificación automatizada en Chromium a 1440, 760 y 390 píxeles de ancho. Pendiente de validación humana.
> - **`0.8.4` (Persistencia local y portabilidad web)**. Guardado automático por origen, protección frente a pestañas desactualizadas, exportación e importación JSON con vista previa y reinicio confirmado ([ADR-042](DECISIONS.md#adr-042)). Verificado con 288 pruebas automáticas y en Chromium a 1440 y 390 píxeles. La persistencia general del núcleo sigue en Post-MVP.
> - **`0.8.5` (Rediseño profesional del dashboard y usabilidad)**. Reorganización del espacio de trabajo en escritorio (`>= 1100px`) con el mapa de comunicación fijo a la izquierda visible de inmediato sin desplazamiento y la columna operativa (guía, banco de trabajo e inspector) a la derecha; sistema visual cohesionado (controles, estados de tarea en tarjetas compactas, contraste en nodos y rutas seleccionadas, explicación clara de recomendaciones consultivas) y adaptación responsiva verificada en `1440×900`, `1366×768`, `760×900` y `390×844` con 294 pruebas automáticas (`255` núcleo + `39` dashboard) y aceptación A–L en Chromium bajo `/universal-agent-orchestrator/`. Pendiente de validación independiente con personas.

> - **`0.8.6` (Integridad web)**. H-01, H-02 y M-01 corregidos. 258 pruebas del núcleo y 41 del dashboard. Aceptación dirigida A–H en Chrome para M-05.
> - **`0.8.7` (Flujo guiado e interacción refinada — ADR-044)**. Guía progresiva por hitos internos en el paso 5 con localización contextual (*Show me where*) sin mutar el estado, avance automático de la guía al completar el paso activo preservando inspección manual y visibilidad, navegación del Inspector con foco predecible y retorno a la tarea de origen, truncado seguro con `clipPath` y texto completo accesible en nodos SVG del grafo, cola operativa mientras hay una tarea en ejecución (notificación inmediata en `task.started` y desacoplamiento de `Queue for later`/`Duplicate`/`Cancel` frente a `Run task`) y aceptación ampliada en Chromium (A–H e I–N a 1440, 760 y 390 px) con 304 pruebas automáticas (`258` núcleo + `46` dashboard). Pendiente de validación independiente con personas.
> - **`0.9.0` (Interfaz web adaptable, ADR-045)**. Navegación plegable, grafo ajustable, inspector contextual, copia de resultados y panel inferior. Se mantiene el formato v1. Pasaron 258 pruebas del núcleo y 52 del dashboard, además de A–Z en Chrome. Pendientes la validación con personas, la licencia y la autorización de publicación.
> - **`0.9.1` (Espacio de grafo extensible, jerarquía configurable y resaltado semántico, ADR-046)**. Cámara en coordenadas de mundo independientes (`[-50000, 50000]`) sin encogimiento inverso, disposición jerárquica `L → R` y `T → B` con posiciones manuales independientes por orientación, resaltado semántico dirigido incremental y extensión aditiva `view` retrocompatible en `uao-workspace` v1. Verificado con 318 pruebas (`258` núcleo + `60` dashboard) y escenarios A–AG en Chrome.
> - **`0.9.2` (Espacio de trabajo acoplable y redimensionable, ADR-047)**. Zonas de acoplamiento **Left**, **Right** y **Bottom** alrededor del grafo central fijo para los 8 paneles (Tasks, Agents, Shared context, Permissions, Efficiency, Inspector, Activity y Run summary), grupos de pestañas, divisiones simultáneas (apiladas en laterales y lado a lado abajo), arrastrar y soltar con vista previa y cancelación con `Escape`, divisores redimensionables por puntero y teclado, menú accesible sin arrastre, persistencia local independiente y validada (`uao.public.workspace.layout.v1`), **Reset layout** no destructivo y adaptación responsiva preservando preferencias de escritorio. Verificado con 324 pruebas (`258` núcleo + `66` dashboard), aceptación A–AM en Chrome (`320–1920` px CSS), comprobación de zoom `100%–200%` e inspección visual de 10 estados. Pendientes validación con personas, licencia open source y publicación autorizada.
> - **`0.9.3` (Demostración interactiva de valor de producto y eficiencia, ADR-048)**. Recorrido interactivo de 5 etapas integrado en el sistema existente de guía progresiva (`dashboard/src/value-demo.js` y `web-workbench.js`, sin cambios en `src/core/` ni nuevas dependencias) que ejecuta operaciones reales sobre `TaskEngine`, `PermissionEngine`, `SharedContextStore`, `EfficiencyEngine`, `TelemetryLog` y `PermissionAuditLog`: (1) contexto versionado `v1` + tarea de solo lectura con inspección y copia del resultado simulado, (2) actualización `v1 → v2` y visibilidad de referencias obsoletas (`Outdated context`), (3) evaluación síncrona de 1 operación permitida y 2 denegadas con auditoría HMAC-SHA256, (4) detección consultiva de redundancia (`Reuse recommended`, `applied: 0`, disposición explícita del usuario) y (5) frontera honesta entre comportamiento real del motor, salida determinista simulada y métricas no medidas (`Unknown`). Incluye protección explícita del espacio del usuario con opción de exportar antes de reemplazar, repetibilidad limpia mediante **Replay demo** y preservación total de la disposición personalizada de paneles acoplables. Verificado con 328 pruebas (`258` núcleo + `70` dashboard), aceptación A–AP en Chrome (escritorio y móvil) e inspección visual de 4 capturas reales. Pendientes validación con personas, licencia open source y publicación autorizada.
> - **`0.9.4` (Seguridad, privacidad, documentación y preparación de publicación, ADR-049)**. Auditoría de seguridad y privacidad del repositorio/historial Git, corrección de IPv6 loopback (`::1`) y `/src/graph-layout.js` en el Control Center local, endurecimiento de claves reservadas/prototipo en `BrowserWorkspaceEngine` y `decodeDockLayout`, documentación bilingüe definitiva (`README.md`, `README_ES.md`), `SECURITY.md`, `CHANGELOG.md`, `docs/RELEASE_NOTES_0.9.4.md`, `docs/PUBLISHING.md` y activos visuales reales en `docs/assets/`, además de evaluación de licencia (Apache-2.0 vs. MIT) y verificación estática para GitHub Pages bajo `/universal-agent-orchestrator/`. Verificado con `332` pruebas automatizadas (`260` núcleo + `72` dashboard) y suite Chromium `A–AP`.
> - **`1.0.0` — Preparación de lanzamiento open source (`feature/release-1.0.0`, ADR-050, pendiente de publicación autorizada)**. Adopción de licencia `Apache-2.0` (`LICENSE`, `THIRD_PARTY_NOTICES.md`, `package.json`/`package-lock.json` en `1.0.0` con `private: true`), rediseño minimalista de `README.md` y `README_ES.md` con los activos visuales definitivos aprobados (`uao-logo.svg`, `uao-logo-on-light.svg`, `uao-workspace-preview.png` y `uao-social-preview.png`), creación de `DEVELOPMENT.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, ampliación de `SECURITY.md`, flujos `.github/workflows/ci.yml` y `.github/workflows/pages.yml` (manual en primer despliegue sobre `main`), `.github/dependabot.yml`, plantillas de issues/PR/release, `docs/RELEASE_NOTES_1.0.0.md` y plan reversible de remediación de privacidad del historial Git en `docs/PUBLISHING.md`. Sin nuevas funcionalidades ni dependencias de runtime; publicación pública, ejecución de CI/Pages, ajustes remotos (incluida la carga manual de `uao-social-preview.png` en GitHub) y remediación de privacidad del historial pendientes de autorización del propietario.

### Fase 0.8+ (opcional tras MVP web público) — Acceso remoto seguro y recuperación

Entregables planificados de **UAO Remote Control** en Fase 0.8 (opcionales para la primera publicación del MVP; no bloquean 1.0-MVP):

- Acceso remoto autenticado al panel privado (completamente separado del dashboard público de demostración).
- Interfaz móvil para consultar agentes activos y en espera, inspeccionar propósito/alcance de solicitudes, responder preguntas (con agrupación opcional sin alterar significado ni fusionar autorizaciones independientes), autorizar o rechazar operaciones concretas, pausar/reanudar/detener agentes y consultar progreso y resultados.
- Notificaciones cuando sea necesaria intervención humana.
- Gestión segura de sesiones, revocación, transporte cifrado, protección contra replay y reconciliación al reconectar.
- Antes de habilitar efectos remotos, evaluar y exigir un registro duradero mínimo de decisiones, consumo y resultados para recuperarse de reinicios. Sin recuperación segura, bloquear esos efectos. La persistencia general sigue en Post-MVP.

**Principios de seguridad obligatorios para UAO Remote Control (pendiente de diseño detallado e implementación futura):**

- Autenticación explícita del propietario y conexiones cifradas de extremo a extremo en tránsito.
- Autorizaciones vinculadas a una solicitud concreta con identidad, vigencia temporal y alcance acotado.
- Protección contra reutilización (replay) de autorizaciones y rechazo determinista de solicitudes obsoletas.
- Registro auditable de decisiones y validación obligatoria de permisos en el backend (`PermissionEngine`).
- Revocación de sesiones y conservación segura de estados pendientes ante desconexiones.
- Ausencia de acceso directo a comandos arbitrarios y ausencia de exposición innecesaria del ordenador a Internet.
- La aprobación humana nunca permite eludir restricciones del proveedor, del sandbox ni del sistema de permisos de UAO, y utiliza únicamente mecanismos de integración oficialmente compatibles con cada proveedor.
- Separación estricta entre el dashboard público de demostración (`demo/`) y el panel remoto privado.

### Fase 0.9 — Estabilización y preparación del lanzamiento *(completada en `0.9.4` / preparación `1.0.0`; publicación pendiente de autorización)*

- Validación de estabilidad del MVP local y revisión final de seguridad (completada en `0.9.4`, [ADR-049](DECISIONS.md#adr-049)).
- Selección de licencia open source (`Apache-2.0`, cerrando [ADR-007](DECISIONS.md#adr-007) mediante [ADR-050](DECISIONS.md#adr-050)) y limpieza de metadatos del paquete (`package.json` en `1.0.0` con `private: true`).
- Revisión final de `README.md` y `README_ES.md` con capturas reales, guía de inicio rápido y URL prevista de la demo pública (activación de GitHub Pages pendiente de publicación autorizada).
- Guía de instalación local y operación segura para Antigravity CLI / ACP (`DEVELOPMENT.md`); `CodexProvider` (`0.6-C`) permanece pendiente.

### Fase 0.9.1 — Adelanto opcional de UAO Skill Manager

Solo si el MVP ya funciona, están terminadas las capacidades esenciales, hay estabilidad suficiente y existe margen real sin retrasar la publicación. En otro caso se mantiene 1.1.

### Fase 1.0-MVP — Publicación open source para Hack Club Clanker

**Criterio de salida del MVP:** repositorio público con licencia definida, demo web en línea, documentación alineada con el código y `build`/`typecheck`/`test` en verde. La disponibilidad del acceso remoto no es bloqueante para publicar el primer MVP funcional.

---

## Futuro (Post-MVP — fuera del alcance del 31 de diciembre de 2026)

**1.1 — UAO Skill Manager** (salvo adelanto a 0.9.1). Catálogo mantenido en el repositorio y posible asistente CLI, sin exigir interfaz gráfica. Recomendaciones por herramientas, proveedor y perfil de proyecto (programación general, frontend, backend, ciberseguridad defensiva, UI/UX, videojuegos, datos o automatización).

La selección, instalación asistida y activación serán voluntarias y selectivas. Se prevén actualización controlada y desinstalación segura, con revisión de procedencia, versiones, licencias, scripts, dependencias, instrucciones maliciosas y cambios de permisos. Ninguna skill podrá ampliar autorizaciones por sí misma. Se podrá estudiar más adelante la recomendación dinámica según la tarea.

Funcionalidades valiosas que se postergan deliberadamente para no poner en riesgo el MVP:

- **Persistencia general en disco / SQLite:** almacenamiento duradero de tareas, resultados, contexto, auditoría y recuperación tras reinicio.
- **Servidor MCP:** exposición oficial de operaciones del núcleo mediante Model Context Protocol.
- **Concurrencia y scheduler avanzado:** ejecución simultánea configurable, prioridades dinámicas y cola persistente.
- **Orquestador automático:** selección adaptativa de ejecutor y nivel de razonamiento basada en historial real.
- **Proveedores adicionales:** activación de OpenCode como adaptador de `Provider`, FreeLLMAPI e integraciones oficiales con APIs de ChatGPT y Gemini.
- **Ampliaciones de seguridad avanzadas:** resto de elementos de PA-3 a PA-6 no imprescindibles para el MVP (auditoría persistente firmada, sandboxing avanzado).
- **Empaquetado y distribución:** publicación en npm, binarios/instaladores y gobernanza comunitaria extendida.
