# Decisiones técnicas (ADR)

Registro breve de decisiones arquitectónicas. Formato inspirado en ADR.

Estados: `propuesta`, `aceptada`, `reemplazada`.

## ADR-001 — TypeScript estricto sobre Node.js con ESM

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** se necesita una base tipada, portable y con bajo consumo de recursos para un proyecto de presupuesto cero.

**Decisión:** usar Node.js >= 22, TypeScript en modo `strict` con comprobaciones adicionales (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `isolatedModules`), módulos ESM (`"type": "module"`, `module`/`moduleResolution: NodeNext`) y target ES2022.

**Consecuencias:**

- Tipado fuerte en contratos y pruebas.
- ESM exige extensiones `.js` en imports relativos.
- Sin CommonJS; los consumidores deberán usar ESM o un bundler.
- Mayor seguridad, a cambio de algo más de disciplina en imports.

## ADR-002 — Cero dependencias de runtime y `node:test`

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** la fundación no necesita runtime externo y el presupuesto es cero.

**Decisión:** no declarar dependencias de runtime. Usar `node:test` y `node:assert/strict` para pruebas. Las únicas dependencias de desarrollo son `typescript` y `@types/node`.

**Consecuencias:**

- Menos superficie de ataque y mantenimiento.
- Pruebas integradas en Node, sin Jest/Vitest.
- Si una fase futura necesita una dependencia, requerirá autorización y registro en este documento.

## ADR-003 — Monolito modular con contratos type-only

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** el producto es amplio, pero la fase inicial debe ser simple.

**Decisión:** comenzar como monolito modular. Los contratos viven en `src/contracts/` y son tipos puros sin lógica. El núcleo, adaptadores e interfaces se añadirán en carpetas separadas cuando exista una fase autorizada.

**Consecuencias:**

- Fácil de ejecutar y depurar en 2 vCPU / 8 GB.
- Sin sobrecarga de microservicios prematuros.
- La separación interna permitirá extraer módulos si hiciera falta.

## ADR-004 — Adaptadores de proveedor detrás de una interfaz única

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** OpenCode, Codex, Antigravity, FreeLLMAPI y futuros proveedores tienen APIs y CLIs distintas.

**Decisión:** todo proveedor implementa `Provider.execute(task, agent): Promise<TaskResult>`. El núcleo solo consume esa interfaz y no importa SDKs ni CLIs de proveedores.

**Consecuencias:**

- Proveedores intercambiables y testeables con dobles.
- Los detalles de autenticación y cuota quedan encapsulados.
- La interfaz podrá ampliarse (cancelación, streaming, salud) con decisiones posteriores.

## ADR-005 — Identificadores string y timestamps ISO 8601

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** se necesitan identificadores y fechas simples, serializables y compatibles con JSON.

**Decisión:** usar alias de tipo sobre `string` para IDs y `IsoTimestamp` (ISO 8601 UTC, por ejemplo `2026-12-16T10:00:00.000Z`). No introducir tipos branded ni UUIDs obligatorios en esta fase.

**Consecuencias:**

- Contratos legibles y fáciles de serializar.
- La generación y validación de IDs queda en el núcleo.
- Si se requiere rigor adicional, se podrán añadir tipos branded sin romper JSON.

## ADR-006 — Compilación de pruebas separada del artefacto de producción

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** el build de producción no debe incluir pruebas.

**Decisión:** `tsconfig.json` compila solo `src/` a `dist/`. `tsconfig.test.json` compila `src/` y `tests/` a `dist-test/`, que está ignorado por Git.

**Consecuencias:**

- `dist/` contiene solo el paquete publicable.
- Las pruebas se ejecutan con Node sobre JavaScript compilado, sin transpiladores adicionales.
- Dos configuraciones pequeñas y explícitas.

<a id="adr-007"></a>

## ADR-007 — Licencia y publicación pendientes

- **Fecha:** 2026-12-16
- **Estado:** reemplazada por [ADR-050](#adr-050)

**Contexto:** el proyecto aspira a ser open source, pero no hay licencia ni gobernanza acordadas.

**Decisión:** mantener `private: true` y `license: UNLICENSED` hasta que se elija licencia. No publicar en npm.

**Consecuencias:**

- Se evita una publicación accidental con términos ambiguos.
- La decisión de licencia se tratará antes de la Fase 1.0.

## ADR-008 — Estados y transiciones de tarea

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** el contrato inicial de `Task` tenía `pending`, `running`, `succeeded`, `failed` y `cancelled`, pero la Fase 0.2 exige una transición explícita `pending -> queued -> running` y un estado conceptual `completed`.

**Decisión:** añadir `queued` a `TaskStatus` y usar `succeeded` como equivalente de `completed`. Transiciones permitidas: `pending -> queued`, `pending -> cancelled`, `queued -> running`, `queued -> cancelled`, `running -> succeeded`, `running -> failed`, `running -> cancelled`. Los estados terminales son inmutables; no se reabren tareas ni se implementan reintentos automáticos.

**Consecuencias:**

- Ampliación aditiva y compatible con los contratos previos.
- Cualquier reintento futuro deberá ser explícito (nueva tarea o estado/registro dedicado).
- La máquina de estados vive en `src/core/task-state-machine.ts` y es reutilizada por el registro y el motor.

## ADR-009 — Registros en memoria e inmutabilidad defensiva

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** la fase no requiere persistencia y se necesita impedir mutaciones accidentales a través de referencias externas.

**Decisión:** usar `Map` en memoria para tareas, agentes y proveedores. Las tareas y agentes se almacenan como objetos congelados y los metadatos planos (objetos/arrays) se clonan y congelan. Los proveedores se guardan por referencia para permitir su estado interno. Reloj e identificadores son inyectables. No hay persistencia en disco.

**Consecuencias:**

- Datos de tareas y agentes seguros frente a cambios externos accidentales.
- Los valores no planos dentro de metadatos no se clonan en profundidad; se esperan datos serializables sencillos.
- Los agentes pueden registrarse antes que sus proveedores; la referencia se valida al encolar y al iniciar.

## ADR-010 — Concurrencia de una tarea por TaskEngine

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** se necesita una primera versión segura frente a carreras sin introducir un scheduler.

**Decisión:** cada instancia de `TaskEngine` permite como máximo una ejecución activa. La comprobación y adquisición del turno ocurren de forma síncrona antes de cualquier `await`. Si se intenta iniciar otra tarea con una activa, se lanza `EngineBusyError` y la tarea solicitada permanece en `queued`. El turno se libera en un bloque `finally` tras finalizar o fallar la ejecución.

**Consecuencias:**

- No hay ejecuciones simultáneas accidentales dentro de un motor.
- No existe cola automática ni planificación de prioridades todavía.
- Escalar concurrencia requerirá revisar esta decisión.

## ADR-011 — Cancelación lógica, AbortSignal y espera efectiva

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** cancelar una tarea no garantiza que un proveedor externo detenga su trabajo; una respuesta tardía no debe convertir una tarea cancelada en exitosa.

**Decisión:** ampliar `Provider.execute` con un tercer parámetro opcional `ProviderExecuteOptions { signal: AbortSignal }` para interrupción cooperativa. `cancelTask` marca la tarea como `cancelled` de inmediato y, si está en ejecución, aborta la señal. El turno de concurrencia no se libera hasta que la promesa del proveedor se resuelve o rechaza, aunque el proveedor ignore la señal. Las respuestas o errores tardíos se ignoran y se conserva un resultado cancelado sintético al confirmarse el fin de la promesa. La cancelación repetida se rechaza. No se implementa timeout.

**Consecuencias:**

- La cancelación lógica no equivale a confirmación de parada externa.
- Un proveedor que ignore la señal y nunca termine puede mantener el motor ocupado indefinidamente (limitación conocida).
- Los proveedores existentes que implementan dos parámetros siguen siendo compatibles.

## ADR-012 — Gestión de errores y resultados del proveedor

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** los proveedores pueden lanzar excepciones, rechazar promesas o devolver resultados inválidos.

**Decisión:** las excepciones síncronas y promesas rechazadas se convierten en un `TaskResult` fallido con código `provider_error` y mensaje genérico, sin propagar ni mostrar detalles internos. Los resultados se validan en runtime (identificadores, estado, invariantes, timestamps UTC y uso opcional); los inválidos se convierten en fallo `invalid_result`. Los resultados válidos se normalizan y congelan antes de almacenarse. Los resultados del proveedor se tratan como datos, nunca como instrucciones ejecutables.

**Consecuencias:**

- El motor no se bloquea por fallos del proveedor y nunca expone secretos en errores generados por el núcleo.
- Los detalles de errores lanzados por el proveedor se descartan deliberadamente.
- El `getResult` conserva el resultado normalizado en memoria.

## ADR-013 — Eventos mínimos y observadores aislados

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** se necesita observar el ciclo de vida sin desarrollar todavía un EventBus general.

**Decisión:** añadir `task.queued` a `EventType` y emitir `task.created`, `task.queued`, `task.started`, `task.succeeded`, `task.failed` y `task.cancelled` mediante suscripción en `TaskEngine`. Los eventos se congelan, usan una cola interna para preservar el orden por tarea ante reentrada y cada observador se ejecuta dentro de `try/catch`; los rechazos asíncronos también se absorben. La desuscripción es idempotente. El payload mínimo contiene estado y estado anterior.

**Consecuencias:**

- Un observador defectuoso no corrompe el estado ni impide que otros reciban eventos.
- Los eventos terminales no se duplican y no se emite éxito tras una cancelación.
- El EventBus general queda para una fase posterior.

## ADR-014 — Experimento de delegación multiagente de la Fase 0.2

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** se autorizó como máximo un subagente `explore` de solo lectura con modelo gratuito confirmado. La inspección efectiva de OpenCode 2.5.1 mostró que `explore` tiene permitidos `shell`, `webfetch`, `websearch` y `external_directory`, y no tiene un modelo propio configurado.

**Decisión:** omitir la delegación al no poder garantizar los permisos técnicos exigidos ni confirmar un modelo gratuito propio del subagente. No se realizó ninguna solicitud al subagente. El agente principal realizó la revisión propia. No se construyó un sistema multiagente genérico en el producto.

**Consecuencias:**

- No hay métricas de tokens, duración ni hallazgos externos de esta delegación.
- La limitación queda documentada; futuras delegaciones requerirán permisos técnicos verificables y modelo autorizado confirmado.

## ADR-015 — MockProvider determinista y offline

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** la Fase 0.3 autoriza exclusivamente un `MockProvider` reutilizable para probar éxito, fallo, excepciones, retrasos, cancelación y respuestas tardías sin red, créditos ni dependencias nuevas.

**Decisión:** implementar `MockProvider` en `src/adapters/mock-provider.ts` como implementación de `Provider`. Las respuestas se consumen en orden (`responses`) con `defaultResponse` de respaldo y tres variantes: `success`, `failure` y `exception`. Cada respuesta admite `delayMs` y `respectAbort` (por defecto `true`); con `respectAbort: false` se ignora el `AbortSignal` para simular respuestas tardías. El reloj es inyectable, la salida por defecto es `mock:<taskId>:<agentId>` y `invocations` expone instantáneas congeladas con secuencia, identificadores, timestamps, estado final y si la señal estaba abortada. La excepción con `delayMs: 0` se lanza de forma síncrona; con retraso se rechaza la promesa. No se añade persistencia ni se modifica el núcleo.

**Consecuencias:**

- Pruebas reproducibles y sin red ni consumo de créditos.
- El escenario que ignora la cancelación permite verificar que `TaskEngine` mantiene el turno ocupado hasta la respuesta tardía y la descarta.
- El registro interno es mutable por la instancia, pero sus instantáneas externas están congeladas.
- Sigue sin existir timeout automático para proveedores que no terminan.

## ADR-016 — Experimento de delegación jerárquica de la Fase 0.3

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** el director debía coordinar tres responsables (`jefe-desarrollo`, `jefe-calidad`, `jefe-supervision`), cada uno con dos trabajadores autorizados, para intentar utilizar nueve subagentes configurados. La inspección previa del entorno de OpenCode no mostró agentes personalizados definidos; solo estaban disponibles los subagentes genéricos `explore` y `general`.

**Decisión:** se intentaron las nueve delegaciones sin eludir restricciones: primero los tres responsables en paralelo y después los seis trabajadores en paralelo para comprobar disponibilidad. Las nueve llamadas devolvieron `Unknown agent: <nombre>` sin crear sesiones. Conforme a la instrucción de continuar si un agente falla, el director realizó en solitario el diseño, la implementación, las pruebas y la documentación; no se sustituyeron por agentes genéricos no solicitados.

**Consecuencias:**

- No hubo jerarquía real de sesiones, modelos por agente, tokens, ejecución paralela efectiva ni aportaciones de los departamentos.
- No existen horas de inicio y fin por agente: las respuestas de error no incluían timestamps. La única marca disponible es la captura del director antes de los intentos (`2026-12-16T09:38:56.436Z`).
- Cualquier repetición futura requiere que los nueve agentes estén realmente configurados y verificar sus permisos y modelos gratuitos antes de delegar.

## ADR-017 — Endurecimiento de la configuración multiagente (Fase 0.3-S)

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** tras el experimento jerárquico 1 → 3 → 6 se identificaron los problemas P-10 y P-11 en `opencode.jsonc`. Los responsables y trabajadores tenían `read` y `glob`/`grep` sobre `*` (solo con excepciones parciales para `.env`), varios subagentes conservaban `edit` y allowlists de `shell` con `npm`, y `documentador` usaba `opencode/tidepool-alpha-free`, cuya disponibilidad y autorización no resultaban comprobables con el catálogo instalado. Antes de autorizar la Fase 0.4 se exige mínimo privilegio efectivo, no solo instrucciones en prompts.

**Decisión:**

- Mantener la jerarquía `director-tecnico` → (`jefe-desarrollo`, `jefe-calidad`, `jefe-supervision`) → seis trabajadores, con `experimental.subagent_depth: 2` y `default_agent: "director-tecnico"`.
- Aplicar denegación por defecto (`*` sobre `*` en `deny`) a los nueve perfiles subagentes y denegar `edit` (cubre edición, escritura y parcheo), `shell`, `external_directory`, `webfetch`, `websearch`, `glob`, `grep`, `skill`, `browser`, `execute` y cualquier acción MCP o de herramientas no autorizada mediante esa denegación por defecto.
- Restringir la lectura de cada responsable y trabajador a una allowlist explícita de rutas por rol. Los archivos protegidos (`package.json`, `package-lock.json`, `tsconfig*.json` y `opencode.jsonc`) solo son legibles por los roles que los necesitan para su función y nunca modificables por subagentes.
- Denegar de forma explícita, después de las allowlists, rutas sensibles y credenciales: `.env*`, claves y certificados (`*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.crt`, `*.cer`, `*.jks`, `*.keystore`), `.npmrc`, `.netrc`, `.git-credentials`, `.git/*`, `.ssh/*`, `*id_rsa*`, `*id_ed25519*`, `*.log`, `*.local`, `*credentials*` y `*secret*`.
- Deshabilitar `glob` y `grep` en los diez perfiles porque su permiso no se evalúa contra la ruta buscada (en `grep` el recurso es la expresión y en `glob` el patrón), por lo que no permiten aplicar de forma fiable la allowlist de lectura.
- Cada responsable solo puede delegar en sus dos trabajadores asignados; los trabajadores no pueden delegar. `director-tecnico` solo puede delegar en los tres responsables.
- `director-tecnico` es el único perfil de la jerarquía con `edit` permitido, y lo hace con `effect: "ask"` para exigir aprobación humana en cada integración. También tiene `shell` denegado.
- Sustituir `opencode/tidepool-alpha-free` en `documentador` por `opencode/muse-ember-1.1-free`. En la verificación con OpenCode 2.5.1 el modelo figura en el catálogo con `status: "active"`, `enabled: true` y coste cero (`input`, `output` y caché a `0`).
- Actualizar los prompts de sistema de los agentes para que describan el modo solo lectura y la integración por parte del director, sin usarlos como sustituto de los permisos técnicos.

**Consecuencias:**

- Los nueve subagentes son de solo lectura y sus aportaciones son propuestas o hallazgos; no pueden modificar archivos, ejecutar comandos ni acceder a red, MCP o directorios externos.
- El director no puede ejecutar `shell`; las comprobaciones `npm run build`, `npm run typecheck` y `npm test` deben ejecutarlas una persona o un agente autorizado en una fase posterior. Las ediciones del director requieren aprobación humana explícita.
- La allowlist de nombres sensibles es defensiva y basada en patrones; no es un escáner de secretos. Un secreto con un nombre no previsto dentro de una ruta permitida no se detectaría automáticamente.
- Los agentes integrados de OpenCode (`build`, `plan`, `explore`, `general`) no forman parte de los diez perfiles personalizados y conservan sus políticas propias si una persona los selecciona explícitamente; los diez perfiles no pueden delegar en ellos. Los agentes ocultos de mantenimiento (`title`, `summary`, `compaction`) tampoco forman parte de la jerarquía.
- El aislamiento es de permisos de herramientas de OpenCode, no una sandbox del sistema operativo: el proceso de OpenCode conserva los privilegios del usuario del host.
- La disponibilidad de los modelos gratuitos depende del catálogo del proveedor `opencode`; debe volver a comprobarse antes de la Fase 0.4. `analista-casos-limite` mantiene `opencode/subq-savant-1.4-free`, que figura como `beta` y gratuito.
- El cambio de configuración se aplica en caliente; para forzarlo en una sesión abierta se recarga con `/reload` (o `opencode reload`). No requiere reiniciar el servicio de fondo.

**Verificación:** con OpenCode 2.5.1 instalado, `opencode debug config` y `opencode debug agents` terminaron con código 0 y mostraron los diez perfiles con sus permisos efectivos. Se ejecutaron 972 comprobaciones no destructivas contra esa configuración efectiva (lectura de rutas permitidas y sensibles, acciones denegadas, delegación y catálogo de modelos), sin leer credenciales ni archivos `.env` reales; todas pasaron.

## ADR-018 — Contratos y motor determinista de permisos (Fase 0.4-A, PA-1)

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** PA-1 exige contratos `Subject`, `Action`, `Resource`, `Effect`, `Policy` y `PermissionDecision`, denegación por defecto, precedencia de `deny` sobre `allow`, reglas por agente, tarea y recurso, validación de identificadores, acciones y patrones, motivos verificables y ausencia de dependencias de un LLM o de paquetes nuevos.

**Decisión:** definir los contratos en `src/contracts/permission.ts` e implementar `PermissionEngine` en `src/core/permission-engine.ts`. El motor es síncrono, no realiza E/S, no importa red ni proveedores externos y admite un `Clock` inyectable. Cada política tiene `id`, `effect`, listas no vacías de patrones `subjects`, `actions` y `resources` (formato `tipo:id`) y `description` opcional. Los patrones admiten `*`; el resto de caracteres se compara de forma literal. La validación en runtime rechaza sujetos, acciones, recursos, efectos, patrones y políticas duplicadas inválidos.

Tabla de precedencia:

| Orden | Condición | Resultado | Motivo |
|---|---|---|---|
| 1 | Alguna política `deny` coincide | Denegar | `explicit-deny` |
| 2 | Ninguna `deny` coincide y alguna `allow` coincide | Permitir | `explicit-allow` |
| 3 | Ninguna política coincide | Denegar | `default-deny` |

Entre políticas del mismo efecto prevalece la más específica: suma del número de caracteres literales de los patrones coincidentes en las tres dimensiones. En empate gana el `id` de política lexicográficamente menor. Un `deny` explícito prevalece aunque exista un `allow` más específico.

La identidad (`Subject`) debe proceder de una frontera de confianza y se pasa explícitamente al motor y al `TaskEngine`. El núcleo nunca lee identidad de `Task.description`, `Task.metadata` ni del resultado de un proveedor. No existe un sujeto administrador implícito: un sujeto llamado `admin` no obtiene privilegios si ninguna política lo autoriza.

**Consecuencias:**

- Las decisiones incluyen `allowed`, `effect`, `reasonCode`, `reason`, `policyId` opcional, `subjectId`, `action`, `resource` y `evaluatedAt`; son congeladas y deterministas.
- Las políticas se copian y congelan al construir el motor; `listPolicies()` devuelve una instantánea congelada.
- No hay registro de auditoría persistente ni autorización de lecturas en esta subfase; se documentan como pendientes de PA-3 en adelante.
- Los comodines en acciones (`*`, `task.*`) son válidos y amplían el alcance de la política que los concede; deben usarse de forma deliberada.

## ADR-019 — Encapsulación de registros y frontera de autorización en TaskEngine (Fase 0.4-A, PA-2/P-02)

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** P-02 señalaba que `TaskRegistry.create/transition`, `AgentRegistry.register` y `ProviderRegistry.register` eran públicos y que `TaskEngine` exponía esos objetos como propiedades `readonly`, lo que no impedía mutarlos. Las pruebas usaban esa vía para fabricar estados, saltándose el motor. PA-2 exige eliminar la exposición pública de operaciones mutantes, ofrecer consultas de solo lectura, impedir saltarse las transiciones, introducir una frontera central de autorización, evitar vías alternativas y no crear un administrador implícito.

**Decisión:**

- Los registros mutables (`TaskRegistry`, `AgentRegistry`, `ProviderRegistry`) dejan de exportarse desde `src/core/index.ts` y pasan a ser campos privados del `TaskEngine`. El motor crea sus propias instancias; `TaskEngineOptions` ya no acepta registros inyectados.
- El motor expone vistas congeladas de solo lectura (`ReadonlyTaskRegistry`, `ReadonlyAgentRegistry`, `ReadonlyProviderRegistry`) sin métodos `create`, `transition`, `register` ni equivalentes internos.
- El estado interno y los métodos auxiliares del motor usan campos y métodos `#private` de JavaScript, de modo que no son accesibles en runtime desde fuera de la clase.
- Las operaciones públicas mutantes son `registerProvider`, `registerAgent`, `createTask`, `queueTask`, `startTask` y `cancelTask`. Todas exigen un `Subject` explícito y llaman primero a un único método privado de autorización; si se deniega, se lanza `PermissionDeniedError` sin mutar estado ni emitir eventos.
- Las transiciones internas consecuentes a una operación ya autorizada se aplican mediante un método privado no reautorizado. No son solicitudes de agentes y no se pueden invocar desde el exterior.
- El alta inicial de agentes y proveedores se autoriza con las acciones `agent.register` y `provider.register`. El host debe concederlas explícitamente en sus políticas; no hay un administrador implícito.
- `createTask` autoriza el recurso virtual `task:new` cuando no se proporciona `id`, porque el identificador aún no existe; las demás operaciones de tarea usan `task:<id>`.
- `TaskEngineOptions.permissions` es obligatorio. Sin políticas, el motor deniega por defecto.

**Consecuencias:**

- Se rompe la API pública anterior que permitía inyectar o mutar registros; las pruebas afectadas se adaptaron para usar la frontera del motor.
- `AgentNotAssignedError` se conserva como invariante interna, pero ya no es alcanzable a través de la API pública porque `queueTask` siempre asigna un agente.
- Las lecturas (`getTask`, `getResult` y vistas) siguen siendo públicas y sin autorización en esta subfase; queda registrado como deuda explícita.
- No hay registro de auditoría persistente. Las importaciones profundas de módulos internos quedan fuera del mapa `exports` del paquete.
- La prohibición de `any` y la cero dependencias de runtime se mantienen; no se modificó `opencode.jsonc`.

## ADR-020 — Reorientación del roadmap al MVP Hack Club Clanker y metodología permanente

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** retomado el proyecto en Windows desde el commit `e030ee9` (con `build`, `typecheck` y 80 comprobaciones en verde), se fija como meta presentar un MVP funcional, open source y con demo web pública para **Hack Club Clanker** antes del **31 de diciembre de 2026**, manteniendo un presupuesto adicional de **0 €**. El roadmap anterior secuenciaba persistencia SQLite y servidor MCP antes del dashboard y de los primeros adaptadores reales, lo que ponía en riesgo el MVP dentro del plazo.

**Decisión:**

- **Posicionamiento:** diferenciar UAO por maximizar la **calidad del desarrollo por token consumido**, no por ejecutar muchos agentes en paralelo.
- **Separación MVP vs. Post-MVP:** priorizar en el MVP (antes del 31/12/2026) las correcciones de seguridad pendientes (Fase 0.4-B), contexto compartido y detección de trabajo redundante con métricas reales (Fase 0.5), adaptadores intercambiables para Codex CLI y Antigravity CLI (Fase 0.6), dashboard visual interactivo con demo web pública e identidad visual ligera (Fase 0.7), y cierre open source con licencia y documentación final (Fase 0.8 / 1.0-MVP).
- **Postergación explícita:** mover a Post-MVP la persistencia en disco/SQLite, el servidor MCP, el scheduler concurrente avanzado, el orquestador automático, FreeLLMAPI y los proveedores adicionales.
- **Metodología permanente de trabajo:** usar Codex y Antigravity CLI como ejecutores intercambiables; trabajar con un único ejecutor por defecto y delegar solo cuando aporte valor demostrable; emplear razonamiento `Medium` de forma habitual y `High` únicamente en tareas complejas; reutilizar contexto y caché para evitar lecturas e investigaciones duplicadas; mantener presupuesto adicional de 0 €.
- **Configuración histórica:** conservar `opencode.jsonc` sin eliminarla ni modificarla.

**Consecuencias:**

- La ruta al MVP es más corta, verificable y coherente con el plazo del 31 de diciembre de 2026.
- El núcleo en memoria sigue siendo la base del MVP; no se añade complejidad de base de datos ni de servidor MCP hasta después de entregar la demo pública.
- Ninguna fase nueva comienza sin autorización explícita y las métricas publicadas deberán basarse siempre en mediciones reales, nunca estimadas o inventadas.

## ADR-021 — Endurecimiento de fronteras del núcleo (Fase 0.4-B1: P-04, P-01, P-06, P-16)

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** la auditoría de seguridad previa a los adaptadores reales identificó cuatro vulnerabilidades en las fronteras en memoria del núcleo: (P-04) resultados defectuosos del proveedor con getters que lanzan o `Proxy` hostiles podían lanzar durante la normalización y dejar la tarea bloqueada en `running`; (P-01) `cloneImmutable` aceptaba claves peligrosas (`__proto__`, `constructor`, `prototype`), invocaba getters, preservaba referencias circulares y valores no planos sin límite de profundidad; (P-06) varios puntos de entrada no validaban en runtime objetos planos, identificadores, `metadata` ni `usage`; y (P-16) `clock`, `idGenerator`, las fechas inexistentes en calendario (como `2026-02-30`) y la coherencia temporal no se verificaban de forma uniforme. Además, `node --test dist-test/tests` ejecutaba `tests/support/test-engine.js` como archivo de pruebas.

**Decisión:**

- **P-04:** envolver la normalización de `TaskResult` en `TaskEngine` con captura defensiva y lectura exclusiva de propiedades propias de datos sobre objetos planos (`assertSafePlainObject` y `readOwnDataProperty`), convirtiendo cualquier resultado defectuoso en fallo controlado (`invalid_result`) que transiciona la tarea a `failed`, emite `task.failed` y libera el turno.
- **P-01:** endurecer `cloneImmutable` para rechazar claves peligrosas (`__proto__`, `constructor`, `prototype`), getters/setters, símbolos, valores no planos, funciones, números no finitos, referencias circulares, profundidad superior a `32` niveles y grafos por encima del presupuesto de nodos; añadir `cloneMetadata` para exigir objeto plano en `metadata`.
- **P-06:** centralizar validaciones en `src/core/runtime.ts` y aplicarlas en `TaskEngine`, `PermissionEngine`, `TaskRegistry`, `AgentRegistry`, `ProviderRegistry`, `task-state-machine` y `MockProvider` (objetos planos sin accessors, identificadores compatibles con políticas de hasta 128 caracteres, prohibición de `parentId === id`, `TokenUsage` con enteros seguros no negativos sin claves extra y rechazo de accessors en `provider.id`/`provider.name`).
- **P-16:** validar que `clock` e `idGenerator` sean funciones al construir, exigir fechas ISO 8601 UTC existentes en calendario real en `isIsoUtcTimestamp`, validar los IDs generados (incluidos los de eventos) y comprobar monotonicidad temporal no decreciente (`>=`) en transiciones, ejecuciones, eventos y `MockProvider`.
- **Descubrimiento de tests:** restringir el script `test` de `package.json` a `node --test "dist-test/tests/*.test.js"` para excluir `tests/support/`.

**Consecuencias:**

- Ningún resultado defectuoso del proveedor puede dejar una tarea atascada en `running`.
- Los datos de entrada y metadatos quedan acotados a estructuras planas acíclicas y serializables; los identificadores no compatibles con el formato de políticas se rechazan de forma temprana con `TypeError`.
- No se introducen dependencias externas ni cambios en los contratos públicos; siguen pendientes para el resto de la Fase 0.4-B la autorización de lecturas, el timeout configurable y la auditoría en memoria de permisos.

## ADR-022 — Autorización de lecturas, aislamiento de eventos y auditoría en memoria (Fase 0.4-B2)

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** tras completar la Fase 0.4-A (ADR-018, ADR-019) y la Fase 0.4-B1 (ADR-021), las operaciones de lectura (`getTask`, `getResult`, `taskRegistry`, `agentRegistry`, `providerRegistry`) y la suscripción a eventos (`subscribe`) seguían siendo públicas sin autorización, `providerRegistry` devolvía la instancia viva de `Provider` con `execute()` y no existía un registro de auditoría en memoria de decisiones `allow`/`deny`.

**Decisión:**

- **Contratos de permisos y auditoría (`src/contracts/permission.ts`):** ampliar `ResourceType` de forma aditiva con `"audit"` y `"event"`, y añadir los contratos puros `PermissionAuditEntry` y `PermissionAuditSnapshot`.
- **Autorización deny-by-default en todas las lecturas, vistas y eventos:**
  - `getTask(subject, taskId)` exige `task.read` sobre `task:<taskId>`.
  - `getResult(subject, taskId)` exige `result.read` sobre `result:<taskId>`, separando la lectura de metadatos de tarea de la lectura de resultados.
  - `taskRegistry.get/has`, `agentRegistry.get/has` y `providerRegistry.get/has` exigen `task.read`, `agent.read` y `provider.read` antes de consultar existencia, evitando oráculos de existencia.
  - `taskRegistry.list/listByStatus`, `agentRegistry.list` y `providerRegistry.list` exigen `task.list`, `agent.list` y `provider.list` sobre `<tipo>:all` y filtran los resultados elemento a elemento según `<tipo>.read` para evitar fugas de recursos restringidos o denegados.
  - `ReadonlyProviderRegistry` devuelve resúmenes congelados `ProviderSummary` (`{ id, name }`) en lugar de la instancia viva de `Provider`, impidiendo que un lector autorizado invoque `execute()` saltándose `TaskEngine` y `PermissionEngine`.
  - `subscribe(subject, listener)` exige `event.subscribe` sobre `event:task`, conserva una copia validada y congelada del `Subject` y filtra cada evento entregado comprobando `task.read` sobre `task:<event.taskId>`.
- **Frontera de confianza endurecida (`normalizeSubject` y validación estricta):** rechazar propiedades inesperadas en `Subject`, `Resource` y `PermissionRequest`; rechazar inconsistencias o suplantaciones entre `Subject.kind`, prefijos de `Subject.id` y `agentId`; mantener prohibida cualquier derivación de identidad desde descripciones, metadatos o resultados.
- **Auditoría acotada en memoria (`src/core/permission-audit-log.ts`):** registro interno privado del `TaskEngine` con búfer FIFO acotado (`DEFAULT_MAX_AUDIT_ENTRIES = 1000`, configurable vía `TaskEngineOptions.maxAuditEntries` hasta `MAX_AUDIT_ENTRIES_LIMIT = 100_000`), secuencia monotónica, contadores de descartes y vista pública congelada de solo lectura `TaskEngine.auditLog` (`list(subject)` y `snapshot(subject)`) protegida por `audit.read` sobre `audit:permissions`.
- **Higiene de secretos en auditoría:** las entradas de auditoría registran únicamente campos estructurales validados (`sequence`, `timestamp`, `subjectId`, `subjectKind`, `action`, `resource`, `allowed`, `effect`, `reasonCode`, `policyId?`), nunca descripciones de tareas/políticas, metadatos, salidas ni errores. El filtrado interno de enumeraciones y eventos no inunda la auditoría ni registra identificadores ocultos bajo el sujeto consultante.

**Consecuencias:**

- Se rompe la firma pública anterior de `getTask`, `getResult`, `subscribe` y de las vistas de registros al exigir `Subject` en toda lectura; `ReadonlyProviderRegistry` deja de devolver objetos `Provider` ejecutables.
- Un perfil de solo lectura (por ejemplo `operator:demo-viewer` en la futura demo web pública sin claves API ni instalación) puede inspeccionar tareas, resultados, agentes, resúmenes de proveedores, eventos y auditoría sin capacidad de mutar el estado ni ejecutar proveedores.
- La auditoría sigue viviendo exclusivamente en memoria y el tamaño máximo descartará las entradas más antiguas si se excede; la persistencia duradera queda fuera de alcance hasta Post-MVP.
- Siguen pendientes para cerrar la Fase 0.4-B el timeout configurable de ejecución y la higiene de entradas para futuras CLIs locales.

## ADR-023 — Timeouts configurables, drenaje/recuperación segura, estabilidad ante fallos de reloj/IDs y redacción centralizada (Fase 0.4-B3)

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** tras completar las Fases 0.4-B1 y 0.4-B2 quedaban tres riesgos críticos antes de avanzar al contexto compartido y a los adaptadores CLI: (1) un proveedor que tardara indefinidamente o ignorara `AbortSignal` podía bloquear el turno sin límite ni recuperación segura; (2) un fallo de `clock` o `idGenerator` una vez que la tarea había entrado en `running` podía interrumpir la finalización y dejar la tarea bloqueada en `running`; y (3) las salidas y mensajes de error devueltos por proveedores carecían de redacción centralizada de secretos y de límites de tamaño.

**Decisión:**

- **Timeout configurable y validado:** añadir `executionTimeoutMs` a `TaskEngineOptions` (por defecto `DEFAULT_EXECUTION_TIMEOUT_MS = 60_000`, máximo `MAX_EXECUTION_TIMEOUT_MS = 86_400_000`) y `StartTaskOptions.timeoutMs` en `startTask`, validados como enteros seguros positivos. Todos los temporizadores (`timeoutTimer` y `settleDelayTimer`) se limpian de forma determinista al finalizar, cancelar, expirar o recuperar.
- **Diferenciación explícita de timeout, cancelación y fallo:**
  - Timeout → `status: "failed"`, `TaskError` con `code: "execution_timeout"` y `retryable: true`, y evento único `task.failed` con `payload.reason: "timeout"` y `payload.errorCode: "execution_timeout"`.
  - Cancelación → `status: "cancelled"`, `error: null`, evento único `task.cancelled` con `payload.reason: "cancelled"`.
  - Fallos del proveedor → `status: "failed"` con `payload.reason` diferenciado (`"provider_failure"`, `"provider_error"`, `"invalid_result"` o `"internal_error"`).
  - Se garantiza como máximo una transición terminal y un evento terminal por tarea; cualquier respuesta o rechazo tardío del proveedor se ignora.
- **Separación entre finalización lógica y detención efectiva + recuperación segura:**
  - Si un proveedor ignora `AbortSignal` tras un timeout o cancelación, la tarea finaliza lógicamente de inmediato pero el turno **no se libera prematuramente**: pasa a fase `"draining"` (`busy: true`, `logicallyFinished: true`, `providerSettled: false`) y bloquea nuevas ejecuciones con `EngineBusyError` hasta que el proveedor se detenga efectivamente.
  - Exponer `getExecutionState(subject)` (protegido por `system.read` sobre `system:execution`) para inspeccionar `phase` (`"idle" | "running" | "draining"`), `busy`, `logicallyFinished`, `logicalTermination`, `providerSettled` y `orphanedExecutions`.
  - Exponer `recoverExecutionSlot(subject)` (protegido por `system.recover` sobre `system:execution`) para liberar explícitamente un turno atascado en `"draining"`, moviendo la ejecución no detenida al conjunto `#orphanedExecutions` (que sigue ignorando resultados tardíos y se limpia automáticamente si la promesa llega a resolverse). Si la tarea sigue activamente en `"running"`, la recuperación se rechaza con `InvalidExecutionRecoveryError`.
- **Estabilidad ante fallos de `clock` o `idGenerator` durante la ejecución:**
  - Mantener la validación estricta de `clock` e `idGenerator` fuera de la ejecución activa (`createTask`, `queueTask` y arranque previo a `running`, preservando ADR-021).
  - Una vez que la tarea entra en `running` (y al cancelar una tarea en `running`), usar `#safeReadClock` (respaldo monotónico con la última marca temporal válida de la tarea), `#safeGenerateEventId` (respaldo determinista `evt-fallback-<n>`) y una red de seguridad en finalización para impedir que un fallo de `clock` o `idGenerator` deje la tarea atascada en `running` o filtre excepciones internas.
- **Redacción centralizada y límites de tamaño (`src/core/sanitization.ts`):**
  - Centralizar la redacción lineal (sin cuantificadores anidados) de secretos conocidos (claves `sk-...`, `AIza...`, tokens GitHub `ghp_`/`github_pat_`, AWS `AKIA`/`ASIA`, cabeceras `Bearer`/`Basic`, JWT, credenciales en URLs, bloques PEM de claves privadas y asignaciones `api_key`/`token`/`secret`/`password`).
  - Limitar `TaskResult.output` (`DEFAULT_MAX_OUTPUT_LENGTH = 65_536`, configurable vía `maxOutputLength`) y `TaskError.message` (`DEFAULT_MAX_ERROR_MESSAGE_LENGTH = 1_024`, configurable vía `maxErrorMessageLength`), aplicando redacción antes del truncado determinista (`...[truncated]`) y normalizando `TaskError.code` si contiene secretos.

**Consecuencias:**

- La Fase 0.4-B queda completada en sus tres subfases (0.4-B1, 0.4-B2 y 0.4-B3) sin añadir dependencias de runtime ni romper la compatibilidad con una futura demo web pública offline (`setTimeout`/`clearTimeout` estándar y módulos puros).
- En JavaScript en memoria no es posible matar a la fuerza una promesa huérfana que ignore `AbortSignal`; la recuperación segura desbloquea explícitamente el turno de capacidad mientras rastrea el número de ejecuciones huérfanas y descarta sus resultados tardíos. La terminación a nivel de proceso corresponderá a los adaptadores CLI en la Fase 0.6.
- La redacción centralizada cubre patrones de secretos conocidos y habituales, pero no sustituye a una gestión adecuada de secretos ni impide que un dato arbitrario sin formato reconocible pase como salida normal.

## ADR-024 — Remediación de confidencialidad de respuestas/errores, identidad consistente en registro y minimización de auditoría (Fases 0.4-B4, 0.4-B5 y 0.4-B6)

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** la revisión independiente de seguridad de Codex sobre la Fase 0.4-B identificó tres brechas residuales antes de avanzar a la Fase 0.5: (1) `queueTask`, `cancelTask` y `startTask` devolvían el objeto completo `Task` o `TaskResult` y errores con identificadores o estados internos (`EngineBusyError`, `InvalidTaskTransitionError`, `UnknownProviderError`, etc.) incluso cuando el sujeto solo tenía permiso de operación (`task.queue`, `task.cancel`, `task.start`) y carecía de permisos de lectura (`task.read`, `result.read`, `agent.read`, `provider.read`); (2) `registerProvider` comprobaba únicamente descriptores propios de `provider.id` y volvía a leer `provider.id` en `ProviderRegistry.register` y en vistas `ProviderSummary`, abriendo vectores de getter heredado en prototipo, TOCTOU mediante `Proxy` y mutación posterior al registro; y (3) `PermissionAuditLog.record` no validaba ni clasificaba entradas mediante categorías seguras predefinidas ni redactaba identificadores que contuvieran patrones de secretos conocidos.

**Decisión:**

- **Separación de permisos de operación y lectura en respuestas y errores (`src/core/task-engine.ts`, `src/core/errors.ts`):**
  - `queueTask` y `cancelTask` solo exigen `task.queue`/`task.cancel` para ejecutar la operación, pero comprueban `task.read` sobre `task:<taskId>` al proyectar la respuesta: sin `task.read` devuelven un `Task` congelado y redactado (`description: "[REDACTED]"`, `priority: "normal"`, `createdAt: "1970-01-01T00:00:00.000Z"`, sin `metadata`, `parentId` ni `assignedAgentId`), manteniendo intacta la tarea interna para lectores autorizados.
  - `startTask` solo exige `task.start` para ejecutar, pero comprueba `result.read` sobre `result:<taskId>` en todas las rutas de retorno usando la copia congelada del `Subject`: sin `result.read` devuelve un `TaskResult` congelado y redactado (`agentId: "[REDACTED]"`, `output: "[REDACTED]"` en éxito, `error: { code: "result_redacted", message: "[REDACTED]", retryable: false }` en fallo, sin `usage` y con timestamps neutrales), preservando invariantes de contrato y conservando el resultado íntegro en `#results`.
  - Los errores `EngineBusyError`, `InvalidTaskTransitionError`, `UnknownAgentError`, `AgentDisabledError`, `UnknownProviderError` e `InvalidExecutionRecoveryError` admiten campos confidenciales opcionales y mensajes genéricos cuando el sujeto no dispone del permiso de lectura correspondiente.
  - Política consistente en operaciones relacionadas: `getExecutionState` omite `taskId` sin `task.read`; `recoverExecutionSlot` omite `abandonedTaskId`/`activeTaskId` cuando el sujeto carece tanto de `task.read` como de `system.read`; `subscribe` omite `payload.errorCode` en eventos `task.failed` cuando el suscriptor carece de `result.read`.
- **Identidad de recurso consistente en autorización y registro (`src/core/runtime.ts`, `src/core/provider-registry.ts`, `src/core/registry-views.ts`, `src/core/task-engine.ts`):**
  - Incorporar `readSafeDataProperty`, que recorre la cadena de prototipos mediante `Object.getOwnPropertyDescriptor` sin invocar getters y rechaza cualquier accessor propio o heredado.
  - `TaskEngine.registerProvider` extrae `id` una sola vez antes de autorizar `provider.register` y pasa ese identificador verificado a `ProviderRegistry.register(provider, id)`, que no vuelve a leer `provider.id`, valida `name` y `execute` sin accessors y almacena un `ProviderSummary` congelado independiente de mutaciones posteriores sobre el objeto `provider`.
  - `registerAgent` y `createTask` toman igualmente una instantánea de lectura única de sus campos propios antes de autorizar y registrar/crear para cerrar TOCTOU con `Proxy`.
- **Minimización de datos en auditoría con campos y categorías seguras predefinidas (`src/contracts/permission.ts`, `src/core/permission-audit-log.ts`):**
  - Añadir los tipos puros `AuditActionCategory` (`"mutate" | "read" | "list" | "event" | "audit" | "system"`) y `AuditResourceScope` (`"entity" | "collection" | "singleton"`) y exponerlos en `PermissionAuditEntry`.
  - Validar estrictamente en `PermissionAuditLog.record` cada campo frente a conjuntos predefinidos (acciones conocidas, `subjectKind`, `resource.type`, `effect`, `reasonCode`, coherencia de `allowed`/`policyId` y timestamp ISO UTC), descartando texto libre (`reason`) y cualquier propiedad extra.
  - Sustituir en `PermissionAuditLog.record` (enmiendas 0.4-B5 y 0.4-B6) todos los identificadores potencialmente sensibles (`subjectId`, `resource.id` con alcance `"entity"` y `policyId`) por referencias opacas internas (`opaque:<namespace>:<hmac-sha256-16hex>`) generadas con una clave aleatoria efímera por instancia (`node:crypto`), sin conservar los valores originales en memoria ni depender de patrones de secretos conocidos. El alcance (`AuditResourceScope`) se determina explícitamente por operación y se valida contra la especificación de cada acción (en lugar de inferirse únicamente del identificador), de modo que entidades con identificadores como `"all"`, `"new"`, `"task"`, `"permissions"` o `"execution"` se clasifican como `"entity"` y se anonimizan preservando la correlación `task` ↔ `result`, mientras que solo las colecciones (`*.list` sobre `"all"`) y singletons reales (`task.create` sin `id` explícito sobre `"new"`, `event.subscribe` sobre `"task"`, `audit.read` sobre `"permissions"`, `system.read`/`system.recover` sobre `"execution"`) conservan sus constantes predefinidas.

**Consecuencias:**

- Se preservan las 118 pruebas previas a 0.4-B4 y las 128 de 0.4-B5 (ampliadas a 129 pruebas en 29 suites) y la compatibilidad completa con la futura demo web offline (un visor de solo lectura con permisos explícitos mantiene visibilidad total y sin capacidad mutante).
- Un sujeto con permisos estrictamente operativos (por ejemplo `task.queue`, `task.cancel` o `task.start` sin `task.read`/`result.read`) puede operar sin obtener contenido confidencial ni provocar fugas por errores de estado o concurrencia.
- Ningún identificador confidencial arbitrario (coincida o no con patrones de secretos conocidos) se almacena en el registro de auditoría, manteniendo correlación determinista por instancia entre sujeto, entidad (`task`/`result`) y política.
- Limitación conocida: no es posible congelar el estado interno de un `Provider` externo (requerido por ADR-009), aunque su identidad registrada (`id` y `name`) sí queda congelada en `ProviderRegistry`.

## ADR-025 — Herramienta interna de cola de desarrollo (`tools/dev-runner/`)

> Registro histórico. ADR-026 sustituye las decisiones de ejecución, bloqueo, recuperación y cuota. Las respuestas de proveedores reales siguen sin verificarse en esta intervención.

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** antes de iniciar la Fase 0.5 se necesita automatizar de forma segura y repetible la ejecución de tareas de desarrollo previamente especificadas y autorizadas alternando Antigravity CLI (`agy` 1.5.32) y Codex CLI (`codex` 0.178.0), sin acoplar el núcleo de UAO ni introducir dependencias externas ni construir un segundo orquestador completo.

**Decisión:**

- **Aislamiento total del producto:** ubicar el runner en `tools/dev-runner/` con su propio `tsconfig.json` (`outDir: dist-dev-runner/`) y cero dependencias de runtime. El artefacto `dist/`, el núcleo `src/` y las 129 pruebas de `tests/` permanecen intactos. El estado temporal, locks, checkpoints y resultados se almacenan en `tools/dev-runner/.runtime/` (excluido de Git).
- **Adaptadores mínimos sobre capacidades CLI reales verificadas:**
  - `AntigravityCliAdapter`: usa `agy -p <prompt> --output-format json --sandbox --disable-slash-commands --mode <accept-edits|plan> --model <id> --effort <level> [--conversation <id>]`, consulta cuota mediante `agy usage --json` y compacta sesiones inactivas mediante `agy conversations compact --yes <id>` solo al superar un umbral de tokens configurable.
  - `CodexCliAdapter`: usa `codex exec --json -C <cwd> -s <workspace-write|read-only> -m <id> -c model_reasoning_effort="<level>" -` (prompt por stdin) y `codex exec resume --json ... <session_id> -`. Dado que `codex` 0.178.0 no ofrece consulta previa de cuota ni compactación headless, la cuota se declara `unknown` hasta detectar un error de cuota confirmado y la gestión de contexto largo usa sesiones nuevas a partir de checkpoints.
- **Seguridad y control determinista:**
  - Escritor único garantizado por bloqueo en memoria más lockfile atómico (`writer.lock` con comprobación de PID vivo) y bloqueo de invocaciones recursivas (`UAO_DEV_RUNNER_ACTIVE=1`).
  - Rechazo estricto de rama `main`/`master`, flags YOLO (`--dangerously-skip-permissions`, `--dangerously-bypass-approvals-and-sandbox`, `danger-full-access`), rutas externas/Runehalo y comandos arbitrarios procedentes de salida de agentes.
  - Validación independiente tras cada turno mediante comandos fijos autorizados (`git diff --check`, `npm run build`, `npm run typecheck`, `npm test`), comprobación de alcance, verificación de integridad SHA-256 de archivos protegidos del runner/checks, escaneo lineal de secretos, preservación de la línea base de 129 pruebas y revisión independiente en modo de solo lectura cuando esté habilitada.
- **Cuotas, checkpoints y métricas observables:**
  - Diferenciación explícita entre `quota_exhausted`, `auth_failure`, `security_denial`, `timeout`, `cancelled`, `malformed_output`, `execution_error` y `validation_failed`.
  - Máximo un cambio automático de proveedor por tarea únicamente ante cuota agotada confirmada, siempre desde un checkpoint estructurado sin secretos ni transcripciones completas; pausa automática de la cola si ambos proveedores están agotados.
  - Máximo dos intentos correctivos ante fallo de validación antes de marcar la tarea como `failed` y bloquear sus dependientes.
  - Métricas estrictamente observables distinguiendo `null` (desconocido) de `0`, sin estimaciones de coste ni ahorro.

**Consecuencias:**

- Se dispone de un prototipo interno comprobado mediante procesos simulados (`tools/dev-runner/tests/`) que valida en la práctica patrones reutilizables para futuras fases (0.5 y 0.6) sin adelantarlas ni contaminar `src/`.
- Antes de ejecutar una cola real, el propietario debe verificar los identificadores exactos de modelos instalados (`agy models` y configuración local de Codex) y marcar explícitamente `authorized: true` en cada tarea.
- Las limitaciones de consulta de cuota de `codex` 0.178.0 y de `agy usage --json` en entornos sin red/escritura quedan explícitamente declaradas como `unknown` en lugar de inventar porcentajes.

## ADR-026 — Endurecimiento del Development Queue Runner (B01–B09 y H01–H09)

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** una revisión independiente posterior a ADR-025 emitió veredicto NO-GO para el uso del runner interno (`tools/dev-runner/`) con agentes reales al detectar nueve bloqueantes (B01–B09) en protección del árbol de trabajo, integridad previa/posterior de validaciones, escritor único y ciclo de vida de procesos, pausa entre procesos, parada ante fallos definitivos, clasificación de cuotas y contexto, validación estricta de respuestas/veredictos, integridad de estado/checkpoints y control del presupuesto adicional de 0 €.

**Decisión:**

- **B01 — Instantáneas verificables por contenido e índice:** exigir árbol limpio al iniciar una nueva ejecución, capturar existencia, tipo (`lstat`/symlinks), hash SHA-256 en disco e `indexOid` (`git status --porcelain=v1 -z --untracked-files=all` + `git ls-files --stage -z`), propagar `validatedBaseline` únicamente tras tareas validadas (nunca tras fallos), detectar cambios durante revisiones de solo lectura y tratar cualquier error de Git como fallo inmediato.
- **B02 — Integridad pre y post validación:** calcular huellas SHA-256 recursivas sobre `package.json`, `package-lock.json`, `tsconfig*.json` y los directorios protegidos del runner (`src/`, `config/`, `tests/`), detener la validación antes de ejecutar `npm` si cambia algún archivo protegido, rama o `HEAD`, impedir listas de comprobaciones vacías o incompletas (incluyendo `git diff --cached --check`), bloquear contadores de pruebas desconocidos y volver a verificar integridad tras las comprobaciones. Se documenta explícitamente que los scripts y pruebas también ejecutan código y que estas comprobaciones no sustituyen al aislamiento del entorno.
- **B03 — Escritor único canónico y grupos de procesos (Linux/WSL):** vincular el lockfile atómico a `.git/uao-dev-runner.writer.lock` sobre la raíz canónica (`realpath`) independientemente de `--runtime-dir`, restringir la ejecución real a Linux/WSL, terminar grupos de procesos completos (`detached: true`, `-pgid` con `SIGTERM` -> `SIGKILL`), confirmar la terminación (contemplando estados zombie en `/proc`) y exigir intervención manual ante terminación no confirmada o bloqueos corruptos.
- **B04 — Pausa cooperativa entre procesos:** usar un archivo de control separado (`pause-request.json`), reservar `state.json` exclusivamente al controlador que posee el bloqueo, distinguir `pauseState: "requested"` vs `"confirmed"`, propagar `AbortSignal` a ejecución, compactación, revisión y comprobaciones, y adquirir el bloqueo canónico antes de modificar estado en `resume`.
- **B05 — Fallo terminal.** Se detiene toda la cola, se bloquean las dependientes y se conserva el trabajo pendiente junto con el historial. Queda retirada la opción de reconocimiento de fallo. El propietario revisará los cambios y decidirá si autoriza una nueva ejecución separada.
- **B06 — Clasificación estructurada conservadora y gestión de contexto:** clasificar exclusivamente desde campos estructurados de error y `stderr`, separar `quota_exhausted` de `rate_limited`, `context_exhausted`, `security_denial` y `auth_failure`, tratar señales contradictorias de forma conservadora y gestionar `context_exhausted` sin cambiar de proveedor (compactación oficial en Antigravity o sesión nueva desde checkpoint en Codex).
- **B07 — Validación estricta de salidas y veredictos:** rastrear truncado (`stdoutTruncated`), rechazar JSON vacío, respuestas incompletas o flujos JSONL de Codex sin evento terminal `turn.completed`, y exigir un único encabezado exacto `VERDICT: APPROVE` o `VERDICT: REJECT` en la primera línea de las revisiones independientes.
- **B08 — Integridad de estado y checkpoints:** vincular `state.json` y cada checkpoint mediante huellas SHA-256 de configuración y prompts, validar identificadores restrictivamente, validar todos los datos persistidos en runtime (sin aserciones ciegas ni descarte silencioso de checkpoints corruptos) y preservar la línea base original al reanudar.
- **B09 — Puerta de presupuesto adicional 0 €:** sustituir `paidCreditsUsed: false` por el tri-estado `"unknown" | "confirmed_zero" | "confirmed_used"`, bloquear ejecuciones reales mientras `budgetPolicy.ownerVerifiedBillingSettings !== true` (aclarando que es una precondición manual y no una garantía técnica de gasto cero) y pausar si una CLI reporta créditos de pago confirmados.
- **Perfiles de modelos y simplificación:** actualizar `tools/dev-runner/config/queue.example.json` con perfiles separados de los modelos verificados (`gemini-4-neon-medium/high`, `gemini-4-carbon-medium/high`, `gpt-6.3-astra` medium/high) manteniendo `authorized: false` y `ownerVerifiedBillingSettings: false`, y reducir duplicación en `controller.ts` mediante helpers comunes de métricas, checkpoints, pausa y revisión.

### Revisión localizada del 16 de diciembre de 2026

La revisión posterior a B01–B09 mantuvo el NO-GO. Estas decisiones sustituyen los comportamientos anteriores que resultaban ambiguos.

- **H01 y H04.** Se elimina la recuperación automática de locks. Un PID ausente permite que queden descendientes. Se exige comprobación manual y se verifica la identidad al liberar. Git, npm, cuota, compactación y ambos tipos de ejecución requieren terminación confirmada. La incertidumbre conserva el bloqueo y deja la pausa sin confirmar. Linux/WSL permite gestionar grupos, con la limitación de procesos que crean otra sesión.
- **H02 y H03.** Se conserva la base original de tarea, se vincula una captura del trabajo pendiente al checkpoint y solo se promueve la instantánea comparada por el validador antes y después de las comprobaciones. Se incluyen rutas, existencia, contenido, modos e índice. Se excluyen artefactos ignorados por Git, con control recursivo adicional de rutas protegidas. La reanudación bajo bloqueo y la siguiente tarea comprueban continuidad.
- **H05 y H08.** Cada solicitud de pausa tiene identidad propia. El escritor guarda la generación atendida sin borrar solicitudes concurrentes. Se propaga la señal también a cuota e inspecciones. Los perfiles se verifican en conjunto y los contadores se contrastan con métricas y límites. Las escrituras siguen siendo atómicas. Se verifica el contenido exacto del prompt antes de usarlo. Los estados antiguos sin la evidencia requerida se conservan para inspección y no se migran automáticamente.
- **H06 y H09.** Se retira el cambio automático de proveedor del piloto. Las restricciones y la autenticación prevalecen. El agotamiento requiere señales coherentes. Se detiene la cola ante incertidumbre, errores de consulta o límites de frecuencia. Implementador y revisor necesitan cuota verificable y gasto adicional cero confirmado. Cualquier señal positiva de gasto prevalece y una medida inválida no demuestra gasto cero. La verificación externa de facturación sigue siendo obligatoria y limitada. Codex queda bloqueado al carecer de preflight verificable. Seleccionar otro proveedor en el futuro requiere autorización y cumplimiento de sus condiciones.
- **H07.** Se exige evidencia terminal positiva del último turno y se comprueba el veredicto completo antes de resumirlo. Se limita la captura a 1 MiB por flujo de forma predeterminada. Se usan fixtures locales. La compatibilidad real queda pendiente.

### Consecuencias

- El runner interno queda respaldado por **58 pruebas locales** (12 base, 19 de B01–B09 y 27 adicionales) sin modificar `src/` ni `tests/` del núcleo de UAO (129 pruebas en 29 suites intactas).
- La herramienta sigue siendo interna y queda pendiente de revisión independiente de Codex y de una prueba controlada antes de cualquier ejecución real de Fase 0.5.

## ADR-027 — Arquitectura del dashboard oficial y demo pública autónoma (`dashboard/` y `demo/`)

- **Fecha:** 2026-12-16
- **Estado:** aceptada

**Contexto:** se necesita implementar la interfaz oficial reutilizable de UAO y una demostración pública independiente basada en el prototipo HTML aprobado, con presupuesto adicional de 0 €, cero dependencias nuevas, separación estricta respecto al núcleo (`src/`) y a `tools/dev-runner/`, y capacidad de apertura directa en navegador sin Node.js, `npm install` ni servicios externos.

**Decisión:**

- **Fuente única de verdad en `dashboard/`:** construir el frontend con HTML, CSS, SVG nativo y módulos ES sin frameworks ni dependencias (`dashboard/src/`), acompañados de declaraciones de tipos TypeScript (`dashboard/types/index.d.ts`) alineadas con `src/contracts/` sin modificar el núcleo.
- **Separación entre UI y fuente de datos:** aislar el escenario local en `SimulatedDataSource` (contrato `DashboardDataSource`, ampliado con control de velocidad `0.5x`/`1x`/`2x`/`4x` y acciones de ciclo de vida individual `pauseAgent`, `resumeAgent`, `stopAgent` con resúmenes de continuidad sujetos a política) y centralizar los permisos dirigidos y revisiones en `PolicyStore`, de modo que la futura integración con `TaskEngine`/`PermissionEngine` sustituya únicamente la fuente de datos sin rehacer la interfaz.
- **Demo pública autónoma en `demo/`:** generar de forma determinista `demo/index.html`, `demo/dashboard.css` y un bundle clásico IIFE `demo/demo-bundle.js` mediante `dashboard/scripts/build-demo.mjs` (sin dependencias), evitando errores CORS de módulos ES al abrir `demo/index.html` vía `file://` y manteniendo compatibilidad directa con GitHub Pages.
- **Compatibilidad con el núcleo Node.js:** no importar ni polyfillear `node:crypto` en el navegador (`src/core/permission-audit-log.ts`, `src/core/runtime.ts`); la futura conexión real se hará a través de un adaptador local autorizado sobre Node.js (ver `docs/DASHBOARD.md`).
- **Verificación local sin dependencias:** respaldar la interfaz con una suite funcional determinista en `dashboard/tests/dashboard.test.js` ejecutada con `node --test` (16 pruebas en 6 suites, cubriendo topología, permisos dirigidos, velocidad de reproducción, animaciones concurrentes, ciclo de vida individual y sincronización de `demo/`).

**Consecuencias:**

- La interfaz pública y el futuro dashboard conectado comparten exactamente la misma identidad visual, componentes, mapa SVG, animador concurrente, editor de permisos, matriz e inspector.
- `src/`, `tests/`, `tools/dev-runner/`, `package.json` y `package-lock.json` permanecen intactos.
- La Fase 0.7 del roadmap sigue planificada hasta que se autorice e implemente la conexión real con el motor.

## ADR-028 — Contexto compartido versionado (Fase 0.5-A), compatibilidad nativa Windows y planificación de UAO Remote Control

- **Fecha:** 2026-12-17
- **Estado:** aceptada

**Contexto:** tras migrar definitivamente el desarrollo a Windows nativo (abandonando WSL y aparcando temporalmente `tools/dev-runner/`), se detectó que `dashboard/scripts/build-demo.mjs` producía resultados mixtos LF/CRLF en Windows con `core.autocrlf=true`, provocando el fallo de sincronización de `demo/demo-bundle.js`. Adicionalmente, el propietario aprobó registrar la planificación de **UAO Remote Control** (panel móvil privado para supervisión e intervención humana) sin implementarlo todavía, e iniciar la **Fase 0.5-A**: infraestructura en memoria de contexto compartido entre agentes antes de abordar la detección automática de redundancias en la Fase 0.5-B.

**Decisión:**

- **Compatibilidad determinista LF/CRLF en Windows y Linux:**
  - Normalizar todas las entradas en `dashboard/scripts/build-demo.mjs` (`normalizeLineEndings`, `\r\n`/`\r` → `\n`) mediante una función pura exportada (`assembleDemoAssets`) para emitir `demo/index.html`, `demo/dashboard.css` y `demo/demo-bundle.js` siempre con LF, con prueba de regresión LF vs. CRLF en `dashboard/tests/dashboard.test.js` sin debilitar la comprobación estricta de sincronización.
  - Añadir `.gitattributes` acotado exclusivamente a `dashboard/** text eol=lf` y `demo/** text eol=lf` para evitar una renormalización masiva del resto del repositorio.
- **Contratos y almacén de contexto compartido (`src/contracts/context.ts`, `src/core/shared-context-store.ts`):**
  - Definir contratos puros `ContextKind` (9 categorías compactas: `requirement`, `technical_decision`, `finding`, `task_result`, `component_contract`, `file_reference`, `progress_summary`, `continuity_summary`, `constraint`), `ContextContent` discriminado (`text` | `structured` | `reference`), `ContextReference`, `ContextProvenance`, `ContextVersionStatus` (`active` | `superseded` | `invalidated`), `ContextRecord` y `TaskContextReferenceStatus`. No almacenar conversaciones completas ni prompts indiscriminados; no introducir bases de datos ni embeddings.
  - Encapsular `SharedContextStore` como detalle interno de `TaskEngine` (sin exportarlo públicamente, siguiendo ADR-019) y exponer la vista congelada de solo lectura `engine.contextStore` (`ReadonlyContextStore`: `get`, `getVersion`, `getHistory`, `has`, `list`) más los métodos autorizados `publishContext`, `updateContext`, `invalidateContext`, `referenceTaskContext`, `getTaskContextReferences` y `subscribeContext`.
- **Aislamiento por ámbito y direccionamiento inyectivo:**
  - Prohibir el carácter `:` en `scopeId` y `contextId` (máximo 60 caracteres) y reservar `"all"` y `"new"`, garantizando un mapeo biyectivo al identificador de recurso `context:<scopeId>:<contextId>` dentro de `PermissionEngine`.
  - Exigir `scopeId` explícito en toda operación y enumeración (sin almacén global), y rechazar referencias entre contextos o desde una tarea que mezclen ámbitos distintos (`ContextScopeMismatchError`).
- **Versionado optimista inmutable e invalidación:**
  - Cada actualización requiere `expectedVersion`, preserva intactas todas las versiones previas, crea una versión inmutable `v+1` con `previousVersionId` y falla atómicamente con `ContextVersionConflictError` o error de validación sin alterar el estado previo.
  - La invalidación marca el elemento como `invalidated` preservando el historial e impide actualizaciones o nuevas referencias (`ContextInvalidatedError`).
  - Las referencias de tareas (`referenceTaskContext`) conservan la versión exacta consumida y `getTaskContextReferences` calcula en vivo su obsolescencia (`stale: status !== "active"`) sin alterar retrospectivamente resultados previos de tareas.
- **Permisos, propiedad, confidencialidad y auditoría:**
  - Reutilizar `PermissionEngine` añadiendo `ResourceType: "context"` y separando acciones `context.create`, `context.read`, `context.list`, `context.update`, `context.update-any`, `context.invalidate`, `context.invalidate-any`, `context.reference` y `event.subscribe` sobre `event:context`.
  - Mantener deny-by-default y separación total respecto a permisos de comunicación/tareas (`task.*`/`agent.*` no conceden acceso a contexto). La publicación no concede actualización, y modificar o invalidar contexto de otro sujeto exige `context.update-any`/`context.invalidate-any`.
  - Aplicar proyección redactada en respuestas de escritura y ocultar `currentVersion` en `ContextVersionConflictError` cuando el sujeto carece de `context.read`; exigir autorización antes de consultar existencia en lecturas y referencias.
  - Registrar decisiones de contexto en `PermissionAuditLog` anonimizando mediante HMAC por instancia los recursos de entidad y colecciones acotadas por ámbito (`<scopeId>:all`), evitando almacenar `scopeId` o `contextId` en claro.
- **Protección de contenido, límites y eventos:**
  - Aplicar clonado profundo inmutable, límites configurables (`maxContextEntries`, `maxContextVersionsPerEntry`, `maxContextContentBytes`, metadatos `8 KiB`, etiquetas y referencias acotadas) y rechazo previo al almacenamiento ante patrones conocidos de secretos o campos de credenciales (`containsKnownSecret` + nombres de campos sensibles). Se documenta explícitamente que la detección por patrones complementa, pero no sustituye, el aislamiento de credenciales en el host y el entorno de ejecución.
  - Emitir `context.created`, `context.updated`, `context.invalidated` y `context.referenced` mediante `subscribeContext` con metadatos estructurales mínimos (nunca contenido, títulos ni metadatos privados), filtrados por `context.read` y `task.read` con observadores aislados.
- **Planificación de UAO Remote Control y preparación futura:**
  - Registrar en `docs/ROADMAP.md` la evolución por fases (0.6 contratos de intervención compatibles con proveedores, 0.7 bandeja local en dashboard, 0.8 panel remoto móvil autenticado y separado de `demo/`) y sus requisitos obligatorios de seguridad, dejando explícito que el acceso remoto no bloquea la publicación del primer MVP y que no se implementa infraestructura de red en esta intervención.
  - Dejar documentados los puntos de anclaje para la Fase 0.5-B (`scopeId`, `kind`, `tags`, `provenance`, `references`, `TaskContextReferenceStatus`) y para `CoreDataSource` en el dashboard (Fase 0.7).

**Consecuencias:**

- La suite del núcleo pasa a **141 pruebas en 35 suites** (129 originales intactas + 12 pruebas nuevas en 6 suites) y la del dashboard a **17 pruebas en 6 suites** en Windows nativo, manteniendo cero dependencias de runtime.
- La Fase 0.5 queda parcialmente avanzada (**0.5-A completada**; **0.5-B pendiente de autorización**); `tools/dev-runner/` permanece intacto y aparcado.
- No se afirman métricas de ahorro de tokens todavía: requerirán mediciones reales en la Fase 0.5-B.

<a id="adr-029"></a>

## ADR-029 — Telemetría antes de la detección de redundancias y revisión de 0.5-A

**17 de diciembre de 2026 · Orden aprobado por el propietario · NO-GO para iniciar 0.5-B**

Esta decisión sustituye la secuencia de ADR-028, que situaba la detección de redundancias en 0.5-B. Primero se medirá la actividad y el consumo en **0.5-B**. Después, **0.5-C** podrá registrar decisiones verificables de reutilización con una base de medición previa. Se conservan las fases posteriores y la planificación de UAO Remote Control.

### Revisión localizada del contexto compartido

Se revisó `78608c9` en Windows nativo. Las 141 pruebas del núcleo (35 suites) y las 17 del dashboard (6 suites) pasaron en un proceso por comando con `--test-isolation=none` tras un error `spawn EPERM` del entorno. Las comprobaciones adicionales se ejecutaron en memoria con la API pública, datos sintéticos y aserciones de Node. No forman parte de esas suites.

Se comprobó la separación entre creación, lectura y actualización, la precedencia de las denegaciones, el filtrado del elemento principal, la redacción de conflictos sin lectura y la auditoría opaca. Las pruebas existentes cubren la inmutabilidad ordinaria, las entradas inválidas y los límites habituales. El reconocimiento de patrones de secretos complementa el aislamiento de credenciales en el host.

| Caso reproducido | Evidencia y ubicación en la revisión | Corrección mínima propuesta |
|---|---|---|
| Lectura indirecta de recursos denegados | Un lector de `a:public` con denegaciones explícitas sobre `task:private` y `context:a:hidden` obtiene `private` y `hidden:v1` en `get`, `getVersion`, `getHistory` y `list`. El filtro `sourceTaskId` confirma la asociación. El evento oculta la tarea pero cuenta la referencia. Véanse `registry-views.ts:296–400`, `shared-context-store.ts:646–666,1065–1069` y `task-engine.ts:2216–2223,2297–2323`. | Aplicar una proyección común por lector también a las respuestas de escritura. Omitir orígenes y destinos sin lectura, autorizar el filtro por tarea y omitir el recuento si revela referencias ocultas. |
| Ámbito oculto en un error | Una tarea legible vinculada a `b` devuelve una lista de referencias vacía a quien solo lee `a`. Al intentar vincularla a `a`, el mensaje y `expectedScopeId` revelan `b` (`shared-context-store.ts:1102–1105`, `errors.ts:199–210`). | Mantener el rechazo y omitir el ámbito interno tanto del mensaje como de las propiedades del error. |
| Existencia de elementos ajenos | Con permiso de actualización o invalidación propia, sin lectura ni permiso sobre elementos ajenos, un elemento ajeno produce `PermissionDeniedError` y uno ausente produce `ContextNotFoundError` (`task-engine.ts:1235–1249,1369–1383`). | Devolver el mismo error público en ambos casos sin lectura y sin autoridad sobre terceros. Conservar los controles de propiedad y la auditoría. |
| Historial inconsistente por reentrada | Con límite de dos versiones, un getter en `tags[0]` inicia otra actualización durante la validación. Ambas usan `expectedVersion: 1`. El historial termina en `[1, 2, 2]`, con dos versiones actuales y contenido distinto en `get` y `getVersion(2)` (`shared-context-store.ts:371–393,823–907`). | Rechazar accesores en arrays sin ejecutarlos. Verificar de nuevo versión, vigencia y capacidad justo antes de escribir, sin invocar código externo entre comprobación y escritura. |
| Referencias nuevas tras invalidación | `referenceTaskContext` rechaza el destino invalidado. `publishContext` y `updateContext` lo aceptan en `references` (`shared-context-store.ts:1093–1096,1189–1219`). | Comprobar `invalidatedAt` al resolver nuevas referencias entre contextos y conservar las históricas. |
| Escritura confirmada sin evento | Al fallar el generador de ID del evento de actualización, la llamada lanza una excepción, la versión 2 queda guardada y el observador solo recibe la creación (`task-engine.ts:1275–1306,2195–2203`). | Resolver los posibles fallos de reloj e ID antes de confirmar la escritura o usar los mecanismos de respaldo del motor. Verificar la coherencia de escritura, respuesta y evento en las cuatro operaciones. |
| Eco de entrada inválida | Un marcador sintético de credencial rechazado sin eco en texto reaparece en el error de `content.kind` inválido (`shared-context-store.ts:510`). | Usar mensajes fijos para discriminantes y claves inesperadas sin interpolar datos del llamador. |

Antes de iniciar la telemetría se deben corregir estos casos, añadir regresiones con controles positivos y negativos y repetir la revisión. Los recuentos de pruebas anteriores no acreditan estas garantías.

### Alcance futuro

La telemetría interna se mantendrá independiente de los servicios externos. UAO no genera actividad artificial para alimentar sistemas de seguimiento de tiempo. No se atribuirá actividad autónoma a una persona. Cualquier integración voluntaria con Hackatime o WakaTime requerirá autorización, comprobar la documentación y los mecanismos oficiales, revisar las reglas aplicables de Clanker y evitar duplicar actividad de los complementos oficiales. Esta decisión no habilita exportaciones ni envíos de heartbeats.

<a id="adr-030"></a>

## ADR-030 — Remediación del contexto compartido en 0.5-A-R

**17 de diciembre de 2026 · Implementada, pendiente de revisión independiente**

Se conserva el diagnóstico de ADR-029 y se corrigen sus siete casos en la API existente, sin cambiar contratos públicos ni añadir dependencias.

| Caso | Decisión y cobertura en `tests/shared-context.test.ts` |
|---|---|
| A-01 | Proyectar los vínculos por lector antes de filtrar. Verificar las cuatro vistas, la respuesta de invalidación, filtros, historial y eventos incluso cuando otro observador ya cambió la versión. |
| A-02 | Revelar el ámbito previo únicamente si hay un vínculo previo legible. Comprobar mensaje y propiedades serializadas con dos sujetos. |
| A-03 | Exigir la misma autoridad sobre terceros ante un destino ajeno o ausente sin lectura. Probar ambas operaciones, denegación explícita y ausencia legible. |
| A-04 | Capturar datos planos sin ejecutar accesores ni trampas de proxies. Excluir escrituras anidadas al preparar y comprobar de nuevo identidad de entrada y capacidad al confirmar. Contrastar las tres vistas del historial con límite de dos versiones. |
| A-05 | Resolver los tres tipos de enlace con la misma regla de vigencia. Mantener versiones históricas de destinos activos y referencias anteriores a la invalidación. |
| A-06 | Preparar respuesta y evento antes de publicar. Inyectar fallos de ID y reloj en las cuatro escrituras y de permisos en proyección y entrega. Comprobar reintento, orden y aislamiento de observadores. |
| A-07 | Usar errores estructurales para claves y tipos inválidos y rechazar patrones de credenciales en identificadores del contexto y de las tareas vinculadas. Comprobar errores serializados y ausencia de eventos. |

La entrada se reemplaza por una nueva instantánea reutilizando las versiones congeladas. Su identidad permite detectar cambios de versión o invalidación sin volver a ejecutar validadores externos. El punto de compromiso une la publicación del estado y la incorporación del evento a la cola local sin ceder control. Una referencia de tarea ya registrada y válida conserva su resultado sin segundo evento. Los fallos previos pueden dejar auditoría de permisos o consumir identificadores, sin publicar el cambio ni su éxito. La entrega posterior es de mejor esfuerzo. El proceso puede perder eventos al terminar y carece de recuperación persistente.

En Windows nativo pasaron `git diff --check`, compilación y tipado. Las 141 pruebas originales se conservan y se añadieron 25, con 166 en 36 suites del núcleo y 17 en 6 del dashboard. El entorno rechazó la creación de procesos de prueba con `spawn EPERM`. Se usó `--test-isolation=none` temporalmente, sin validar aislamiento entre archivos. Quedan fuera de la garantía los canales temporales, el contenido libre copiado por un publicador, el compromiso del host y los fallos fatales del proceso. 0.5-B requiere revisión independiente y autorización expresa.

<a id="adr-031"></a>

## ADR-031 — Decisiones fiables para el control local y remoto

**17 de diciembre de 2026 · Requisitos futuros, sin implementación de comunicaciones**

Una respuesta puede perderse después de aceptar una orden y una petición puede perderse antes de llegar. En ambos casos la interfaz conservará la identidad original y consultará al servicio. Solo una confirmación vinculada al estado comprometido permite mostrar una decisión definitiva.

En 0.6 la primera decisión válida comprometida resolverá la solicitud de forma atómica. Su consumo será único dentro del estado controlado por UAO. En 0.7 la bandeja local distinguirá confirmación, autorización y ejecución. El panel privado requerirá autenticación y permisos incluso en loopback. En 0.8 el control remoto añadirá transporte seguro, revocación, protección contra replay y reconciliación. Se adelanta como requisito condicionado a los efectos remotos un registro mínimo duradero que impida reutilizar aprobaciones tras reiniciar. Sin él se mantendrán bloqueados esos efectos. La persistencia general seguirá en Post-MVP.

No se promete ejecución exactamente una vez en proveedores externos. La incertidumbre sin evidencia de reconciliación impide el reintento automático. La publicación del primer MVP local seguro puede continuar sin acceso remoto. Véanse el [diseño y los casos de aceptación pendientes](ARCHITECTURE.md#comunicaciones-fiables).

<a id="adr-032"></a>

## ADR-032 — Cierre de 0.5-A-R y telemetría interna de 0.5-B

**17 de diciembre de 2026 · GO independiente de 0.5-A-R · 0.5-B implementada y pendiente de revisión independiente**

Según la revisión independiente de Gemini 4 Carbon High comunicada por el propietario, los siete defectos de ADR-029 se resolvieron dentro del alcance auditado. Carbon validó el aislamiento predeterminado de Node con 166 pruebas del núcleo y 17 del dashboard, sin bloqueantes ni hallazgos importantes pendientes. El GO y la autorización del propietario desbloquearon 0.5-B. Se conserva el NO-GO histórico. En el entorno de esta intervención volvió a aparecer `spawn EPERM` con el aislamiento predeterminado. Se usó temporalmente `NODE_OPTIONS=--test-isolation=none` para las pruebas, sin cambios permanentes.

F-01 (diagnósticos de `clonePlainInput`) queda opcional y F-02 (retención conjunta de tareas, mapas y referencias) queda para la política de persistencia Post-MVP. Ninguna bloquea esta fase. Se mantiene F-03 como requisito de confianza. Los adaptadores futuros construirán `Subject` desde una sesión autenticada y nunca desde JSON del cliente.

### Decisión

1. Capturar en `TaskEngine` las transiciones comprometidas, la invocación, la recuperación y la resolución observada del proveedor. Reutilizar registros, resultados validados y contexto versionado para las demás medidas. Las proyecciones de suscriptores son parciales y el registro de permisos tiene otra finalidad.
2. Conservar en memoria una identidad por tarea y fase. Ante duplicados conservar el primer hecho, señalar contradicciones y cerrar la admisión al alcanzar el límite. Aislar los fallos de captura y declarar cobertura incompleta. No se garantiza persistencia ni ejecución única fuera de la instancia. Si se admiten varios intentos por tarea hará falta una identidad por intento. Se mantiene la separación de ADR-031 entre solicitud, autorización y efecto.
3. Medir duración con reloj monotónico y presentar fechas UTC. Distinguir cierre lógico, drenaje y ejecución huérfana. Calcular suma, lapso y unión de ocupación por separado. Sin evidencia, la actividad efectiva sigue desconocida. Las declaraciones de uso proceden del resultado normalizado y las simulaciones conservan su identificación. Se prohíbe inferir horas humanas o alimentar servicios de seguimiento externos.
4. Autorizar cada consulta, filtrar antes de agregar y exponer únicamente datos estructurales congelados. Las métricas se limitan a la selección visible. Se descartan por ahora una segunda copia del historial de contexto, un bus de consumidores y métricas de ahorro sin evidencia. Véanse [permisos, límites y garantías](ARCHITECTURE.md#62-telemetría-interna-y-cobertura).

### Decisión de planificación del propietario

UAO Skill Manager queda para 1.1 tras publicar el MVP, con adelanto opcional a 0.9.1 solo si el MVP es funcional, estable, completo en lo esencial y hay margen real sin retrasos. El catálogo y la posible CLI requerirán revisión de procedencia, licencias, dependencias, instrucciones y permisos, con selección voluntaria y sin ampliación unilateral de privilegios. Esta decisión no autoriza implementación ni instalación.


<a id="adr-033"></a>

## ADR-033 — Motor de eficiencia consultivo y detección de redundancia en 0.5-C

**17 de diciembre de 2026 · 0.5-B aprobada por Gemini 4 Neon High (GO comunicado por el propietario, commit `f2a9456`) · 0.5-C implementada y pendiente de revisión independiente**

### Hallazgos de 0.5-B

- **B-01.** Se mantiene la retención en memoria de hasta 1.000 historiales sin expulsión. Persistencia, rotación y retención conjunta pasan a Post-MVP. El umbral compartido debe reconsiderarse si se introducen fronteras multiusuario independientes.
- **B-02.** Las tareas ejecutadas, pendientes y canceladas antes de invocar al proveedor se separan en `getEfficiencySummary`. No se inventan ceros: lo no demostrable queda en `unknown`. `executedTaskIds` es la entrada adecuada para `getExecutionMetrics`.
- **B-03.** La procedencia explícita de adaptadores reales y simulados se aplaza a 0.6.
- **B-04.** Cuatro regresiones permanentes en `tests/telemetry.test.ts` (fallo transitorio del reloj en `started`, precedencia de `conflict`, desbordamiento de `measureIntervals`, denegación individual de `telemetry.scope` y `context.list`). El comportamiento de producción ya era correcto y no se modificó.

### Decisión

1. **Solo consultivo.** `TaskEngine.evaluateEfficiency` compara una tarea `pending` o `queued` con tareas anteriores y devuelve una decisión congelada con `applied: false`. No cambia estados, no invoca proveedores, no crea resultados y no cancela tareas ajenas. La aplicación automática queda aplazada: exigiría una política confiable, revalidar permisos y vigencia en el punto de compromiso y una evolución de la máquina de estados que 0.5-C no justifica. Una detección no es una autorización permanente.
2. **Equivalencia exacta declarada, nunca similitud.** Dos tareas son equivalentes solo si coinciden la descripción literal (sin normalizar), `metadata.equivalence` (`taskType`, `parameters`, `constraints`, `scopeId`, comparados en forma canónica y delimitada), el conjunto de versiones de contexto referenciadas y el `providerId`. Una diferencia en cualquiera es `not_equivalent`. Sin `equivalence` válida solo hay coincidencia textual (`potential_duplicate`). Una dimensión no verificable (agente sin asignar, referencias ilegibles) da `insufficient_evidence`. No hay fingerprints expuestos ni modelos, embeddings o consultas externas.
3. **Reutilización conservadora.** `reusable_result` exige coincidencia exacta, resultado `succeeded` íntegro y legible por el solicitante, ausencia de versiones invalidadas y clasificación `pure_query` de ambas tareas. La clasificación (`classifyTaskEffect`, acción `efficiency.classify`) procede solo de un sujeto autorizado, es inmutable y nunca de metadatos del agente. Una versión histórica `superseded` referenciada explícitamente por ambas tareas sigue siendo compatible y se anota como limitación. Las tareas sin clasificar, con efectos o con estado externo (`reads_external_state`, `mutates_state`, `external_effects`) no se reutilizan. El contexto compartido no prueba el estado del sistema de archivos (`external_state_not_verified`).
4. **Permisos antes de comparar.** Solo se comparan candidatos cuya tarea, agente, proveedor, referencias de contexto y (si están terminados) resultado sean legibles por el solicitante; el resto se omite sin dejar rastro en identificadores, contadores, motivos ni cobertura. Las acciones nuevas (`efficiency.evaluate`, `efficiency.classify`, `efficiency.aggregate`) son deny-by-default.
5. **Telemetría.** `getEfficiencySummary` cuenta `evaluated`, `redundancyDetected` (coincidencia exacta en curso o con resultado verificado) y `reuseRecommended` a partir de la última decisión por solicitante y tarea (acotada a 1.000, sin expulsión), revalidando la visibilidad actual. `applied` es `0` y `savings` es `unknown`: el consumo del resultado original no se duplica ni se presenta como ahorro medido. Una estimación futura de ahorro deberá ser explícita y contrafactual.
6. **Límites.** Búsqueda lineal del más reciente al más antiguo con un máximo de 256 candidatos visibles (`searchComplete: false` y `search_limit_reached` si no cubre todos); el coste en el peor caso es lineal en el historial por las comprobaciones de permiso. Perfil canónico ≤ 8 KiB y profundidad ≤ 8. Sin índices.
7. **Idempotencia.** Evaluar de nuevo sustituye la decisión registrada y no suma contadores. Dos tareas independientes equivalentes conservan identidades distintas.

### Frontera y aplazamientos

- `reuse_context` no se implementa: no existe aún un vínculo verificable entre un resultado y un contexto publicado. La evidencia incluye las referencias de contexto compartidas (`sharedContext`).
- Perfiles Economy, Balanced y Quality: sin implementar. Se apoyarán en este motor sin relajar permisos, integridad ni las comprobaciones de reutilización ([BACKLOG](BACKLOG.md), EFF-01).
- Presupuestos de tokens, reservas y checkpoints (0.6+): fuera de alcance. Los límites estrictos solo serán posibles con proveedores que los verifiquen; el resto serán orientativos. El motor aportará la base de decisiones de reutilización sobre la que se medirá el consumo evitado.
- Revocación: cada evaluación se calcula con los permisos y el contexto vigentes y la decisión previa no se reutiliza; el resumen revalida la visibilidad. Falta una prueba de revocación en caliente porque `PermissionEngine` es inmutable tras su construcción.

<a id="adr-034"></a>

## ADR-034 — Remediación localizada 0.5-C-R del motor de eficiencia

**Estado:** implementada; pendiente de revisión localizada. ADR-033 se conserva como registro histórico.

**Contexto.** La revisión independiente de Neon (Ponytail Audit) dio GO consultivo a 0.5-C con 0 bloqueantes y seis hallazgos (E-01 a E-06). El propietario decidió corregir los tres importantes antes de 0.6.

| Hallazgo | Corrección |
| --- | --- |
| E-01 resumen obsoleto | `getEfficiencySummary` revalida localmente cada decisión conservada. |
| E-02 clasificación por agentes | `classifyTaskEffect` rechaza sujetos `agent` aunque tengan comodín. |
| E-03 saturación silenciosa | Nuevo `decisionCoverage`. |
| E-04 terminología | Delimitada y documentada; sin cambio de contrato. |
| E-05 saturación de telemetría | Sin cobertura completa, una tarea sin `invoked` es `unknown`. |
| E-06 regresiones | Seis pruebas nuevas en `tests/efficiency.test.ts`. |

1. **Vigencia.** `evaluated` es histórico: decisiones conservadas (última por solicitante y tarea). `redundancyDetected` y `reuseRecommended` cuentan solo recomendaciones vigentes ahora; `staleRecommendations` cuenta las conservadas que dejaron de serlo. La revalidación es local y no busca redundancias ni registra decisiones: la tarea evaluada sigue `pending`/`queued`; el candidato sigue legible y, según el caso, en curso o `succeeded` con resultado legible; y las referencias compartidas siguen presentes y no invalidadas. Una nueva evaluación sigue siendo la única fuente de una decisión actual.
2. **Frontera de confianza.** Solo `system` y `operator` con `efficiency.classify` y `task.read` clasifican. Un `agent` se rechaza tras `PermissionEngine`, con denegación auditada (`default-deny`) sin contenido de la tarea. La semántica del comodín no cambia. La clasificación sigue siendo inmutable y `metadata.equivalence` no la establece.
3. **Cobertura.** `decisionCoverage` es `incomplete` cuando el registro está lleno (1.000) y una tarea visible consultada no tiene decisión conservada para el solicitante. Las entradas existentes se actualizan con el registro lleno. No hay estructuras para decisiones descartadas ni indicador por sujeto. Semántica conservadora: no distingue «nunca evaluada» de «descartada» y revela como mucho que el registro está lleno, solo para tareas que el solicitante ya puede leer.
4. **Telemetría degradada.** Sin cobertura `complete`, la ausencia de `invoked` no prueba falta de ejecución y la tarea cuenta como `unknown`.
5. **E-04.** `verified_result` significa coincidencia interna exacta, resultado íntegro y clasificación `pure_query`. No acredita el estado externo (`external_state_not_verified`). La aclaración de nombres se aplaza a 0.6 o a antes de cualquier reutilización automática.
6. **Pendiente.** Estado externo verificable, identidad de intentos, procedencia del adaptador, revalidación antes del despacho y aplicación autorizada de decisiones. Los casos timeout y draining no tienen prueba específica: el motor solo mira estados terminales y en curso.
7. **Condiciones para 0.6.** Revisión localizada de esta remediación y autorización expresa del propietario.

<a id="adr-035"></a>

## ADR-035 — Arquitectura de integración de agentes reales (0.6-A)

**17 de diciembre de 2026 · Arquitectura aprobada para diseño; sin adaptador real ni inferencia todavía**

### Contexto

Con 0.5-C-R cerrada y el defecto residual en `#stillValid` corregido (revalidación exacta de los conjuntos de referencias de contexto de ambas tareas frente a `decision.sharedContext` para `reusable_result` e `in_flight_equivalent`, preservando permisos e invalidación sin revelar referencias ocultas ni re-ejecutar la búsqueda), UAO necesita conectar agentes reales detrás del contrato `Provider` con el menor acoplamiento y riesgo posibles.

### Evidencia documentada frente a verificada localmente

| Proveedor | Interfaz documentada | Fuente oficial | Verificación local (sin inferencia) |
| --- | --- | --- | --- |
| Antigravity CLI | `agy acp` (ACP JSON-RPC sobre stdio) | https://antigravity.google/docs/cli/acp/ | Instalado `agy 1.6.0` (`agy.exe` nativo); `agy acp --help` confirma `--stdio`, `--sandbox`, `--disable-telemetry`, `--login`. |
| OpenCode | `opencode acp` (ACP JSON-RPC sobre stdio) | https://opencode.ai/docs/cli/acp/ | Instalado `opencode 1.19.6` (wrapper `.ps1`); `opencode acp --help` confirma servidor ACP, `--cwd`, `--pure`. |
| GitHub Copilot CLI | `copilot --acp` (ACP sobre stdio) | https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server | No instalado (solo shim de VS Code). |
| Codex CLI | `codex app-server` (JSON-RPC propio sobre stdio) | https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md y https://developers.openai.com/blog/codex-as-a-platform | Instalado `codex-cli 0.178.0` (wrapper `.ps1`); `codex app-server --help` lo marca explícitamente `[experimental]`, soporta `--stdio`, `--strict-config`. |
| ACP Spec / SDK | JSON-RPC 2.0 sobre stdio (`initialize`, `session/new`, `session/prompt`, `session/update`, `session/cancel`, permisos) | https://agentclientprotocol.com/protocol/overview | Documentado; `@agentclientprotocol/sdk` (Apache-2.0) no instalado. |

### Decisión

1. **Dos familias de adaptadores sobre `Provider`:**
   - **Adaptador ACP compartido (`AcpProvider`)** para agentes compatibles con ACP (`agy acp`, `opencode acp`, futuro `copilot --acp`), parametrizado por configuración mínima del proveedor.
   - **Adaptador específico `CodexProvider`** sobre `codex app-server --stdio` para hilos, turnos, streaming y aprobaciones bidireccionales de Codex.
2. **Cliente ACP interno mínimo frente a `@agentclientprotocol/sdk`:** Se elige un cliente ACP interno mínimo sobre `node:child_process` y `node:readline` (~150–250 líneas de TypeScript estricto) en lugar de instalar `@agentclientprotocol/sdk` (Apache-2.0). Motivos: mantiene cero dependencias de runtime, evita dependencias transitivas (p. ej. Zod/utilidades RPC), reduce la superficie de ataque al implementar únicamente el subconjunto cliente necesario y da control total sobre límites de buffer, redacción de secretos y cierre de procesos en Windows. Se reevaluará el SDK oficial solo si ACP v2 o capacidades complejas de IDE lo justifican.
3. **Sin cambios de contrato en `src/contracts/` en 0.6-A:** El contrato `Provider` (`id`, `name`, `execute(task, agent, options?: { signal }) => Promise<TaskResult>`) es suficiente para el primer hito real. Las sesiones del proveedor (`sessionId`/`threadId`) permanecen internas y efímeras por tarea. Cuando el proveedor no reporte uso verificable, se omite `usage` y el núcleo conserva `usage: "unknown"`, `cost: "unknown"` y `quota: "unknown"`. La procedencia confiable (`simulated` frente a real, B-03) y los contratos de aprobación humana con consumo atómico (ADR-031) se incorporarán de forma localizada en 0.6-B/0.6-C con cargas útiles reales verificadas.
4. **Primer proveedor recomendado (`agy acp` vía `AcpProvider`):** Priorizado por reutilización inmediata (el mismo cliente sirve para `opencode acp` y futuro `copilot --acp`), estabilidad (no marcado `[experimental]` a diferencia de `codex app-server`), seguridad del ciclo de vida en Windows (`agy.exe` nativo frente a wrappers `.ps1`) y banderas de contención (`--stdio`, `--sandbox`, `--disable-telemetry`). UAO nunca pasará `--dangerously-skip-permissions`.
5. **Invariantes de seguridad, ciclo de vida y facturación:**
   - Cancelación y cierre confirmado: al activarse `AbortSignal`, el adaptador envía cancelación de protocolo, termina el árbol de procesos de forma segura en Windows y solo resuelve la promesa tras confirmar la salida del proceso (alineado con `draining`/`settled` de `TaskEngine`).
   - Aprobaciones fail-closed: toda solicitud de permiso o herramienta recibida del agente se deniega por defecto salvo aprobación explícita vinculada a la solicitud.
   - Autenticación únicamente mediante mecanismos oficiales del proveedor (`agy acp --login`, sesión oficial de CLI); prohibido extraer credenciales, leer tokens privados o eludir controles.
   - Autorización explícita del usuario antes de consumir recursos reales. Una suscripción o cuenta configurada nunca demuestra acceso garantizado, coste cero adicional ni cuota ilimitada. Prohibido el fallback automático a modelos o APIs de pago.

### Limitaciones pendientes

- Compatibilidad real de protocolo de las versiones instaladas (`agy 1.6.0`, `codex 0.178.0`, `opencode 1.19.6`) no ejecutada todavía (sin inferencia en 0.6-A).
- Consumo real de tokens, cuota y coste adicional siguen `unknown` salvo fuente oficial verificable.
- Identidad de intento/ejecución multi-intento y registro duradero de aprobaciones quedan para 0.6-C y 0.8 respectivamente.

<a id="adr-036"></a>

## ADR-036 — Primer adaptador ACP mínimo y procedencia confiable (0.6-B)

**17 de diciembre de 2026 · Implementado y verificado offline; smoke test real pendiente de autorización expresa**

### Contexto

Siguiendo [ADR-035](#adr-035), 0.6-B implementa el primer adaptador real reutilizable (`AcpProvider`) sobre un cliente ACP stdio mínimo sin dependencias de runtime, inicialmente orientado a Antigravity (`agy acp`), junto con la procedencia explícita de adaptadores (B-03) en `ProviderRegistry` y `TaskEngine`.

### Decisión

1. **Subconjunto ACP v1 implementado (`src/providers/acp/`):**
   - Transporte JSON-RPC 2.0 sobre `stdio` delimitado por salto de línea (`\n`, UTF-8, sin saltos de línea incrustados), con límites acotados de tamaño de trama (`maxMessageBytes`), solicitudes pendientes (`maxPendingRequests`), salida (`maxOutputLength`) y `stderr` (`maxStderrBytes`).
   - Métodos cliente soportados: `initialize` (validando estrictamente `protocolVersion === 1` y declarando `clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }`), `session/new` (`mcpServers: []`), `session/prompt` y notificación `session/cancel`.
   - Notificaciones servidor procesadas: `session/update` filtrada por `sessionId` activo (`agent_message_chunk` de texto).
   - Solicitudes servidor->cliente: `session/request_permission` siempre **fail-closed** (prefiere opción `reject_once` si existe; en caso contrario responde `{ outcome: { outcome: "cancelled" } }`, nunca `allow_*`); cualquier otro método servidor->cliente (`fs/*`, `terminal/*`, etc.) se rechaza con `-32601` (`Method not found`).
2. **Ciclo de vida del subproceso en Windows (`AcpClient` y `AcpProvider`):**
   - Invocación segura con `spawn(..., { shell: false, windowsHide: true })`, ejecutable y argumentos fijos procedentes exclusivamente del host confiable (nunca de metadatos de tarea/agente) y rechazo en construcción de banderas que omitan permisos o sandbox (`--dangerously-skip-permissions`, `--yolo`, `--no-sandbox`, etc.).
   - Una sesión y un subproceso aislado por ejecución; guardia de ejecución única (`#inFlight`); sin reintentos automáticos ni fallback.
   - `session/cancel` o un `stopReason: "cancelled"` no prueban terminación del proceso. `AcpClient.close()` cierra `stdin`, espera la salida confirmada y escala a `SIGTERM`/`SIGKILL` si es necesario; si `settlement.settled` es `false`, `AcpProvider` devuelve fallo `acp_process_unsettled` y nunca informa recursos liberados.
   - No se afirma contención completa de árboles de procesos nietos en Windows (`child.kill()` actúa sobre el PID hijo directo); esta limitación queda explícita.
3. **Procedencia confiable de adaptadores (B-03):**
   - `TaskEngine.registerProvider(subject, provider, { provenance })` permite al host confiable registrar la procedencia (`"real"` o `"simulated"`) en `ProviderRegistry` sin alterar `ProviderSummary` ni los contratos públicos de `src/contracts/`.
   - Los adaptadores en `simulatedProviders` (como `MockProvider`) no pueden registrarse como `"real"` (se lanza `TypeError`). Ninguna respuesta `TaskResult` puede declarar o modificar `simulated`, `usageSource`, `cost` ni `quota`. `AcpProvider` omite `usage`, manteniendo `usage`, `cost` y `quota` en `"unknown"`.
4. **Frontera de autorización y smoke test opt-in:**
   - `AcpProvider` exige `authorized: true` explícito del host confiable para invocar un subproceso.
   - `scripts/smoke-antigravity-acp.mjs` permanece fuera de `npm test`, exige `UAO_AUTHORIZE_LIVE_ACP_SMOKE=1`, usa directorio temporal aislado, `ANTIGRAVITY_ACP_ARGS` (`acp --stdio --sandbox --disable-telemetry`), timeout estricto y limpieza verificada. No se ha ejecutado inferencia real en 0.6-B.

### Limitaciones pendientes

- La compatibilidad en vivo con `agy 1.6.0` (handshake, formato exacto de `session/update` y restricciones reales de `--sandbox`) solo se confirmará tras autorización expresa del smoke test; las pruebas de 0.6-B/0.6-B-R validan el transporte y el protocolo de forma determinista contra un doble Node.js offline.
- Denegar `session/request_permission` y usar un `cwd` temporal aislado **no** prueban aislamiento del sistema operativo ni garantizan contención de subprocesos descendientes en Windows (**D1**): `processSettled` confirma únicamente la salida del hijo directo. La ejecución con herramientas habilitadas permanece bloqueada hasta disponer de contención adecuada de descendientes.
- Aprobaciones humanas interactivas, `CodexProvider`, persistencia de sesiones y puentes MCP quedan fuera de 0.6-B / 0.6-B-R.

### Remediación 0.6-B-R (corrección de auditoría)

- **Ciclo de vida del proceso (B1, B2, I1):** `AcpClient` distingue fallo de arranque (`!spawned && pid === undefined`) de errores posteriores al arranque (como `kill EPERM`), exigiendo siempre observación real del evento `exit` del hijo directo. Si tras el cierre acotado la terminación sigue incierta, `AcpProvider` mantiene `busy === true` y su promesa pendiente hasta confirmar la salida del hijo directo (preservando `draining` y recuperación autorizada de `TaskEngine`), registrando `unsettledShutdown: true` y fallo `acp_process_unsettled` sin inventar limpieza exitosa. La cancelación y el plazo compartido (`performance.now()`) se propagan por `initialize`, `session/new` y `session/prompt`.
- **Registro confiable (B3):** `TaskEngine.registerProvider` restringe el registro de proveedores a sujetos `system` u `operator` autorizados incluso bajo políticas wildcard de agentes, preservando `PermissionEngine` y auditoría estructural denegada.
- **Orquestación del smoke test (B4):** `scripts/smoke-antigravity-acp.mjs` corrige `new PermissionEngine({ policies })`, exige coincidencia exacta (`===` sin `trim()`), terminación normal (`end_turn`), reporte estrictamente estructural sin salida/errores/stderr crudos, y limpia el directorio temporal únicamente tras confirmar el cierre; si el cierre es incierto, conserva el directorio y reporta incertidumbre. Exporta `runAntigravitySmokeTest` para verificación offline con proveedor inyectado.
- **Superficie, confidencialidad, límites y protocolo (I2–I6):** `AcpClient` deja de exportarse públicamente; `AcpProvider` rechaza ejecutables relativos y hereda por defecto un subconjunto mínimo de variables de entorno de SO/runtime; `createAntigravityAcpProvider` restringe el ejecutable a `agy`/`agy.exe` y argumentos fijos; `stopReason` se valida contra el conjunto ACP oficial (`end_turn`, `max_tokens`, `max_turn_requests`, `refusal`, `cancelled`) y `sessionId` externo se omite de `AcpProviderInvocation`; se ignoran chunks vacíos, se acota la cola saliente de `stdin` (`maxOutgoingQueueBytes`) y el historial de invocaciones (`maxInvocations`); la recolección de salida se detiene síncronamente al recibir la respuesta de `session/prompt`, se rechaza UTF-8 inválido (`TextDecoder` fatal), el truncado no se presenta como éxito y `session/request_permission` valida sesión activa, turno activo, no cancelación y unicidad de `optionId`.
- **Prerrequisitos locales antes de autorizar el smoke test en vivo:** (1) verificar soporte efectivo de `--sandbox` en `agy 1.6.0` bajo Windows, (2) confirmar modo de ejecución de solo texto sin herramientas ni escritura, (3) confirmar restricciones reales de sistema de archivos fuera del directorio temporal, (4) verificar manualmente cuenta activa y configuración de facturación con gasto adicional 0 €, y (5) autorización expresa separada del propietario antes de ejecutar `UAO_AUTHORIZE_LIVE_ACP_SMOKE=1`.

### Resultado del primer smoke test en vivo (WSL2 aislado)

- **Entorno verificado:** usuario aislado de WSL2 `uaosmoke` (`/home/uaosmoke/uao-smoke`, ejecutable `/usr/local/bin/agy`).
- **Resultado observado:** respuesta exacta `UAO_ACP_OK`, duración medida `8230.9928 ms`, finalización normal (`end_turn`), cierre confirmado del proceso hijo directo, cero procesos residuales observados y limpieza del espacio de trabajo temporal.
- **Datos no disponibles:** tokens, coste adicional y cuota permanecen en `unknown`.
- **Bloqueos vigentes:** la ejecución en vivo con herramientas habilitadas continúa bloqueada; la ejecución nativa en Windows 10 continúa bloqueada por aislamiento insuficiente.

<a id="adr-037"></a>

## ADR-037 — Centro de Control local mínimo sobre `TaskEngine` (0.7-A)

**21 de diciembre de 2026 · Implementado y verificado localmente**

### Contexto

Para entregar un MVP demostrable antes del 31 de diciembre de 2026 (Hack Club Clanker) sin añadir dependencias ni un segundo motor de ejecución, el dashboard existente (`dashboard/`) debe conectarse al núcleo real (`TaskEngine` + `PermissionEngine`) manteniendo estrictamente separada la demo pública (`demo/`) y el límite de ejecución en vivo (`LIVE`).

### Decisión

1. **Backend HTTP local mínimo (`src/control-center/local-server.ts`) y arranque (`scripts/start-control-center.mjs`):**
   - Vinculado exclusivamente a loopback (`127.0.0.1`, `localhost` o `::1`); rechaza cualquier dirección externa.
   - Autenticación explícita generada por el host (`Authorization: Bearer <token>` + `X-UAO-CSRF` con comparación en tiempo constante), validación estricta de `Host`, `Origin` y `Sec-Fetch-Site`, sin cabeceras CORS permisivas, `Cache-Control: no-store`, CSP estricta y límites de tamaño de petición (`16 KiB`) y respuesta (`512 KiB`).
   - El cliente nunca aporta identidades `Subject` confiables (cualquier campo `subject` en el cuerpo se rechaza con `400`). Toda lectura y mutación pasa por `TaskEngine` y `PermissionEngine` usando un `Subject` propiedad del host (`operator:local-control-center`).
   - Expone únicamente el mínimo necesario: `GET /api/state`, `POST /api/tasks`, `POST /api/tasks/:taskId/start`, `POST /api/tasks/:taskId/cancel` y la ruta controlada `POST /api/live/smoke`.
2. **Separación estricta de modos (`DEMO` / `LOCAL` / `LIVE`):**
   - `DEMO`: `demo/` y `dashboard/index.html` estáticos conservan `SimulatedDataSource` sin ninguna referencia a `/api` ni conexión automática a un backend local.
   - `LOCAL`: el servidor local inyecta `#uao-local-config` y carga `dashboard/src/local-main.js` + `dashboard/src/core-data-source.js` (polling acotado cada 500 ms), reutilizando `GraphView` y `ActivityView` con estados, resultados y telemetría reales de `TaskEngine` sobre `MockProvider` (etiquetado explícitamente como simulado; tokens, coste, cuota y tiempo activo en `Unknown` cuando no existen).
   - `LIVE`: la ruta `/api/live/smoke` bloquea incondicionalmente `win32` (`windows_isolation_blocked`) sin fallback nativo en Windows y exige activación explícita del host (`liveSmokeEnabled: true`) más confirmación por solicitud (`RUN_UAO_ACP_SMOKE`) para ejecutar únicamente la tarea fija de solo texto aprobada (`Reply with exactly: UAO_ACP_OK`).

### Consecuencias

- Cero dependencias de runtime nuevas y cero duplicación de lógica de ejecución.
- La edición de políticas desde el navegador permanece deshabilitada en modo `LOCAL` (`PermissionEngine` es autoridad exclusiva del backend).
- La ejecución en vivo desde Windows queda diferida a la frontera aislada Windows-a-WSL2 (`uaosmoke`) regulada en [ADR-038](#adr-038).

<a id="adr-038"></a>

## ADR-038 — Puente restringido Windows-a-WSL2 para smoke test en vivo, contención B1–B4 y versionado numérico (0.7.2)

**24 de diciembre de 2026 · Implementado y verificado offline; smoke test supervisado desde dashboard listo para autorización expresa**

### Contexto

En Windows 10 el aislamiento nativo de subprocesos para `agy acp` sigue siendo insuficiente ([ADR-036](#adr-036)), mientras que el entorno aislado WSL2 (`Ubuntu`, usuario no privilegiado `uaosmoke`, sin unidades Windows montadas y con `WSLInterop` deshabilitado) ya superó el primer smoke test CLI controlado. Para conectar el Control Center local ([ADR-037](#adr-037)) con esa frontera sin relajar garantías de seguridad ni duplicar el motor, se implementó el puente restringido `AntigravityWslSmokeProvider` y se sometió a auditoría y remediación independiente (B1–B4). Asimismo, el propietario adoptó numeración semántica de hitos (`0.7.2`) en sustitución de sufijos alfabéticos de subfase.

### Decisión

1. **Puente restringido Windows-a-WSL2 (`src/providers/wsl/antigravity-wsl-smoke-provider.ts`):**
   - Invoca exclusivamente una ruta absoluta confiable de `wsl.exe` (`C:\Windows\System32\wsl.exe` por defecto) con `shell: false`, entorno Windows mínimo sin `WSLENV` y lista fija de argumentos (`WSL_SMOKE_FIXED_ARGS`) hacia `Ubuntu` / `uaosmoke` bajo `/usr/bin/env -i`.
   - Solo admite el prompt fijo aprobado de solo texto (`Reply with exactly: UAO_ACP_OK`), exige `authorized: true` del host, prohíbe reintentos automáticos y nunca hace fallback a ejecución nativa en Windows.
   - Registra el proveedor con procedencia `"real"` en `TaskEngine` y conserva tokens, coste y cuota en `"unknown"`.
2. **Garantías de contención y remediación B1–B4:**
   - **B1 — Liquidación conservadora de procesos:** las señales pre-abortadas nunca lanzan `wsl.exe` (`settlementEvidence: "not_started"`). La sonda de liquidación (`WSL_SETTLEMENT_CHECK_SCRIPT`) inspecciona `/proc` usando únicamente `stat().uid` bajo identidad verificada `uaosmoke` (`uid > 0`, `euid === uid`, `selfVisible === true`, `inspectionErrors === 0`, `otherUserProcesses === 0`), sin leer nunca `/proc/*/environ` ni credenciales. La terminación o salida de `wsl.exe` en Windows (incluidos códigos de salida no nulos, `stderr` o `stdout` parcial/truncado/malformado) nunca basta por sí sola para probar que el arranque en Linux concluyó: `startupUncertain` permanece en `true` salvo evidencia estructurada válida de Linux (`validation !== null && validation.ok`), impidiendo que una observación temprana de cero procesos en `/proc` oculte una creación tardía de procesos.
   - **B2 — Recuperación y concurrencia local al proceso:** protección `single-flight` tanto en `AntigravityWslSmokeProvider` (`#inFlight || #unsettled`) como en `ControlCenterServer` (`isLiveExecutionUnresolved`). Mientras una ejecución en vivo siga activa o sin liquidación confirmada, el servidor bloquea `liveCapability.available`, `/api/live/smoke/prepare`, `/api/live/smoke`, `/api/execution/recover` (`409 live_settlement_unconfirmed`) y el arranque de tareas ordinarias, incluso si se invocara `TaskEngine.recoverExecutionSlot` directamente.
   - **B3 — Verificación de aislamiento previa y en línea:** `isValidPositiveRuntimeProbe` exige `available === true` y las 8 comprobaciones booleanas en `true`. El Control Center re-sondea el entorno WSL2 antes de preparar y antes de despachar, y `WSL_PREFLIGHT_AND_SMOKE_SCRIPT` revalida identidad `uaosmoke`, ausencia de montajes `drvfs`/`9p` de unidades Windows e inhabilitación de `WSLInterop` dentro de la misma invocación fija de Linux inmediatamente antes de importar `runAntigravitySmokeTest`.
   - **B4 — Frontera dedicada de autorización en vivo:** `verifyOrdinaryAgentAllowed` rechaza en `POST /api/tasks` y `POST /api/tasks/:taskId/start` todo agente asociado a proveedores en vivo o con procedencia `"real"` (`403 live_authorization_required`), falla en cerrado sin silenciar `PermissionDeniedError` si faltan `agent.read` o `provider.read`, consume de forma síncrona y atómica el `confirmationToken` de un solo uso emitido por `POST /api/live/smoke/prepare`, y cancela la tarea encolada si el arranque inicial falla.
3. **Versionado numérico de hitos (`0.7.2`):**
   - El proyecto adopta hitos numéricos tipo semántico (`0.7.2` para el cierre de esta verificación y remediación) y mensajes Conventional Commits naturales en inglés, difiriendo la actualización de metadatos de paquete hasta el momento de empaquetado/publicación aprobado.

### Limitaciones y restricciones operativas obligatorias

- La contención de B2 es **local al proceso Node.js en memoria**: no ofrece bloqueo distribuido entre múltiples instancias ni persistencia tras reiniciar el servidor.
- Las comprobaciones de B3 verifican prerrequisitos de aislamiento de WSL2, pero **no** constituyen un sandbox completo del sistema operativo ni garantizan contención general de árboles de subprocesos arbitrarios con herramientas habilitadas.
- Para el primer smoke test supervisado desde el dashboard rigen cuatro restricciones operativas obligatorias: (1) una única instancia activa del Control Center, (2) ninguna ejecución manual concurrente del script de smoke, (3) prohibido reiniciar el servidor para sortear una ejecución con liquidación pendiente (`unsettled`) y (4) prohibido lanzar una segunda ejecución en vivo hasta confirmar la liquidación completa de la anterior.

<a id="adr-039"></a>

## ADR-039 — Edición Web Pública Funcional en navegador sobre el núcleo real de UAO (0.8.0)

**24 de diciembre de 2026 · Implementada y verificada (pruebas unitarias + Chromium headless)**

### Contexto

Para cumplir con el requisito de **Hack Club Clanker** de ofrecer una aplicación pública utilizable directamente desde un enlace estático en GitHub Pages (`/universal-agent-orchestrator/`, presupuesto adicional 0 €, sin instalación, terminal, Node.js, claves API ni acceso al equipo del autor), la demo estática previa (`SimulatedDataSource` guionizado) resultaba insuficiente para demostrar la orquestación interactiva real de UAO. Al mismo tiempo, debía evitarse duplicar `TaskEngine`, crear un motor falso independiente, debilitar la protección de referencias opacas en auditoría o empaquetar proveedores Node.js (`AcpProvider`, `AntigravityWslSmokeProvider`) ni el Control Center local en el bundle público.

### Decisión

1. **Adaptador mínimo de plataforma del núcleo (`src/core/platform.ts` y `src/core/platform.browser.ts`):**
   - Se encapsulan las únicas cinco dependencias Node.js del núcleo (`randomBytes`, `createHmac`, `randomUUID`, `performance.now`, `isProxy` y `Buffer.byteLength`) detrás de `src/core/platform.ts` para Node.js (sin ningún cambio de comportamiento ni debilitamiento en backend) y `src/core/platform.browser.ts` para navegador.
   - En navegador, `platformRandomBytes` exige Web Crypto CSPRNG (`crypto.getRandomValues`, fail-closed sin fallback débil), `platformHmacSha256Hex` implementa RFC 2104 HMAC-SHA256 (FIPS 180-4) con salida idéntica bit a bit a `node:crypto`, `platformRandomUUID` utiliza `crypto.randomUUID` con fallback RFC 4122 v4 sobre CSPRNG para `file://`, `platformNowMs` usa `performance.now()` y `platformUtf8ByteLength` usa `TextEncoder`. `platformIsProxy` devuelve `false` al no existir primitiva nativa en navegador, conservando todas las demás validaciones estructurales de `immutable.ts`.
2. **Runtime de navegador sin dependencias (`src/browser/`):**
   - `BrowserSimulatedProvider` implementa `Provider`, se registra en `simulatedProviders` (marcando `simulated: true` e `includesSimulations: true` en telemetría), respeta `AbortSignal`, produce salidas deterministas dependientes de la entrada del visitante claramente etiquetadas como simuladas y omite `usage` para conservar tokens, coste y cuota en `unknown`.
   - `BrowserWorkspaceEngine` instancia el `TaskEngine` real, `PermissionEngine` real (tanto para acciones del núcleo como para rutas dirigidas `agent.message` deny-by-default), `SharedContextStore`, `TelemetryLog`, `EfficiencyEngine` y `PermissionAuditLog`, soportando gestión dinámica de agentes, creación/ejecución/cancelación de tareas, prevención de inicios duplicados, publicación/versionado/invalidación de contexto compartido con restricciones por sujeto (p. ej. `agent:review` de solo lectura), flujo de ejemplo modificable y reinicio limpio (`example` / `empty`).
3. **Empaquetado estático determinista sin nuevas dependencias (`dashboard/scripts/build-demo.mjs` y `dashboard/src/web-workbench.js`):**
   - El empaquetador sustituye `core/platform.js` por `core/platform.browser.js`, envuelve los módulos compilados de `dist/core/` y `dist/browser/` en un cargador aislado sin colisiones de nombres, genera `dashboard/src/uao-browser-core.js` (ESM) y `demo/` (IIFE + CSS + HTML en LF con rutas relativas `./`) y verifica en compilación (`assertSafePublicBundle`) la ausencia de módulos `node:*`, `Buffer.byteLength`, `CoreDataSource`, `/api/state`, `AcpProvider`, `AntigravityWslSmokeProvider`, `child_process` e `innerHTML`.
   - `BrowserWorkbenchApp` reutiliza `GraphView`, `MatrixView`, `InspectorView`, `ActivityView` y `MessageAnimator` extendidos para agentes dinámicos, garantizando que toda animación del grafo corresponde a eventos reales del motor o mensajes autorizados por `PermissionEngine`.

### Consecuencias

- Cero dependencias nuevas de runtime o compilación y cero duplicación de lógica de dominio.
- El Control Center local (`src/control-center/`, `local-main.js`) y las pruebas previas de `DashboardController` permanecen intactos y separados de `demo/`.
- La edición pública es compatible con GitHub Pages bajo `/universal-agent-orchestrator/` y `file://`, quedando pendiente únicamente la habilitación y publicación explícita de Pages tras autorización del propietario.

<a id="adr-040"></a>

## ADR-040 — Estabilización de la Edición Web Pública y alineación de pruebas B1 del puente WSL2 (0.8.1)

**24 de diciembre de 2026 · Implementada y verificada (`276/276` pruebas automatizadas + aceptación funcional en Chromium)**

### Contexto

Tras implementar `0.8.0` ([ADR-039](#adr-039)), quedaba pendiente un fallo en `tests/wsl-smoke-bridge.test.ts` (`handles malformed JSON, simulated report spoofing, and oversized stdout safely`: `execution_timeout` frente a `malformed_smoke_report`), además de verificar extremo a extremo el adaptador `src/core/platform.browser.ts`, la honestidad semántica de permisos en cliente y el despliegue estático bajo `/universal-agent-orchestrator/`.

### Decisión y correcciones confirmadas

1. **Causa raíz y corrección en `tests/wsl-smoke-bridge.test.ts` (sin regresión de producción):**
   - El comportamiento de `AntigravityWslSmokeProvider` preserva fielmente la garantía **B1** de [ADR-038](#adr-038): cuando `wsl.exe` termina con JSON malformado (`malformed_smoke_report`) o `stdout` truncado por tamaño (`bridge_stdout_overflow`), el arranque en Linux es incierto (`startupUncertain === true`), por lo que el proveedor **no** confía en un escaneo temprano de `/proc`, registra su `errorCode` diagnóstico en `WslSmokeExecutionRecord`, marca `containmentState.unsettled = true` (`settlementEvidence: "uncertain"`) y mantiene su promesa pendiente para que `TaskEngine` venza lógicamente con `execution_timeout` y retenga capacidad en `draining`.
   - El fallo provenía de aserciones previas a B1 en ese escenario de prueba (y de un título de suite sobrescrito como `waitForExecutionRecord`). Se restauró `describe("AntigravityWslSmokeProvider")` y se actualizaron las aserciones para verificar por separado el `execution_timeout` + `draining` de `TaskEngine`, el `errorCode` diagnóstico del proveedor (`malformed_smoke_report` / `bridge_stdout_overflow`), el bloqueo `provider_busy` tras recuperación externa del turno y el camino `settlement_probe` cuando sí existe reporte estructurado válido con `processSettled: false`.
2. **Fidelidad del adaptador de navegador (`src/core/platform.browser.ts` y `tests/browser-edition.test.ts`):**
   - Se normalizaron sustitutos UTF-16 desapareados a `U+FFFD` en el codificador UTF-8 de respaldo para igualar exactamente a `TextEncoder` y `Buffer` de Node.js tanto en longitud de bytes como en HMAC-SHA256.
   - Se añadieron pruebas unitarias directas del comportamiento `fail-closed` cuando falta `crypto.getRandomValues` y del respaldo RFC 4122 v4 sobre CSPRNG cuando `crypto.randomUUID` no está expuesto (p. ej. orígenes `file://`).
3. **Estabilización funcional de `BrowserWorkbenchApp` (`dashboard/src/web-workbench.js`, `dashboard/src/inspector-view.js` y `demo/`):**
   - Al aplicar cambios de política que revocan una ruta con mensajes en tránsito, `BrowserWorkbenchApp` cancela inmediatamente los tokens afectados e impide que `onMessageComplete` los contabilice como entregados.
   - La interfaz explicita que `PermissionEngine` en navegador evalúa el modelo de políticas de la sesión en cliente y **no** constituye una frontera de seguridad del host frente a un usuario que controle su propio navegador.
   - Se ajustaron los mensajes y tonos de estado al finalizar tareas (`succeeded` / `cancelled` / `failed`) y al reiniciar un workspace personalizado (`empty`), y se ocultó la etiqueta `Pause & Apply` exclusiva de la reproducción simulada clásica.

### Validación, limitaciones y prerrequisitos de publicación

- **Validación ejecutada:** `git diff --check`, `npm run build`, `npm run typecheck`, `npm test` (**255/255** pruebas en 47 suites, incluidas **8/8** en `tests/browser-edition.test.ts` y **9/9** en `tests/wsl-smoke-bridge.test.ts` verificadas en ejecuciones repetidas), `node dashboard/scripts/build-demo.mjs` y `node --test dashboard/tests/dashboard.test.js` (**21/21** pruebas en 8 suites) — **276/276** pruebas automatizadas en verde. Aceptación en Google Chrome headless bajo `/universal-agent-orchestrator/` superada en los cinco bloques (flujo de ejemplo, workspace personalizado, permisos y contexto, eficiencia consultiva y despliegue estático) con `0` errores de consola, `0` excepciones y solo 3 peticiones estáticas locales (`index.html`, `dashboard.css`, `demo-bundle.js`).
- **Limitaciones vigentes en navegador:** proveedor determinista simulado sin inferencia LLM real; evaluación de permisos en cliente como modelo funcional de sesión (no frontera de seguridad frente a manipulación del propio navegador); `platformIsProxy` en `false` en navegador (preservado en Node.js vía `node:util/types.isProxy`); estado efímero en memoria por pestaña; hasta 8 agentes activos en el grafo; y tokens, coste, cuota, actividad humana y ahorro medido mantenidos en `Unknown`.
- **Prerrequisitos antes de publicar:** (1) decidir y aplicar licencia open source definitiva cerrando [ADR-007](#adr-007), (2) alinear metadatos de `package.json` cuando se autorice el empaquetado/lanzamiento, y (3) revisión final, commit, push y habilitación expresa de GitHub Pages bajo `/universal-agent-orchestrator/` con autorización del propietario.

<a id="adr-041"></a>

## ADR-041 — Usabilidad, primera experiencia en la Edición Web Pública y metodología de desarrollo revisada (0.8.2)

**24 de diciembre de 2026 · Implementada y verificada (277/277 pruebas + Chromium escritorio y pantalla reducida)**

### Contexto

Las pruebas manuales del propietario sobre la Edición Web Pública (`0.8.1`) confirmaron que, aunque el núcleo real en navegador funcionaba técnicamente, un visitante nuevo tenía dificultades para descubrir las acciones principales (ver resultados de tareas, editar permisos de conexión, crear y adjuntar contexto compartido, observar recomendaciones consultivas de redundancia y entender etiquetas técnicas). Asimismo, se acordó simplificar la metodología de desarrollo del MVP para priorizar el ritmo de entrega antes del 31 de diciembre de 2026.

### Decisión

1. **Primera experiencia guiada y descartable (`dashboard/src/web-workbench.js`):**
   - Se presenta una barra de bienvenida no intrusiva con dos puntos de partida explícitos (*Try example workflow* y *Start from scratch*), descartable y recuperable desde el botón *Guide* de la cabecera.
   - El recorrido interactivo guía al visitante por 5 acciones reales del motor: seleccionar un agente, crear y ejecutar una tarea, inspeccionar su resultado en el *Inspector*, editar una conexión y comprobar el permiso, y compartir contexto + duplicar una tarea para observar la recomendación de redundancia.
2. **Jerarquía visual, divulgación progresiva y flujos simplificados (`dashboard/src/web-workbench.js`, `dashboard/src/inspector-view.js`, `dashboard/styles/dashboard.css`):**
   - Formularios de tareas, agentes y contexto reducidos a los campos esenciales, con valores por defecto razonables y opciones técnicas agrupadas bajo secciones desplegables (`<details>`).
   - Acciones contextuales directas desde el *Inspector* (resultado primero en tareas, botones *New task* / *Edit connections* en agentes y *View result* / *Duplicate* en la lista de tareas y en la barra de realimentación).
   - Preajustes de dirección legibles en conexiones (*Can send*, *Can receive*, *Both directions*, *No connection*) preservando `PermissionEngine`, los selectores individuales y la vista avanzada *Permissions* (matriz).
   - Edición versionada en línea de contexto compartido con explicación clara de accesos denegados y referencias obsoletas (*outdated*), más explicaciones en inglés sencillo de recomendaciones consultivas de redundancia sin estimar ahorros ni omitir tareas automáticamente.
   - Ritmo de ejecución simulada ajustado (`providerDelayMs: 900`) para que las animaciones de mensajes reales sean fáciles de seguir en el grafo.
3. **Metodología de desarrollo revisada (`AGENTS.md` y `docs/ROADMAP.md`):**
   - Validación automatizada obligatoria tras cada implementación; auditorías independientes reservadas para hitos mayores; sin LLM Council para el MVP; versionado pre-lanzamiento flexible (`0.x.y`) según trabajo y tiempo restantes; y versión `1.0.0` reservada para la entrega final de Hack Club Clanker.

### Validación

- `git diff --check`, `npm run build`, `npm run typecheck`, `npm test` (`255/255`), `node dashboard/scripts/build-demo.mjs` y `node --test dashboard/tests/dashboard.test.js` (`22/22`) — **277/277** pruebas automatizadas en verde.
- Aceptación interactiva en Google Chrome headless sobre `demo/` servido en `/universal-agent-orchestrator/` en escritorio (`1440×900`) y pantalla reducida (`760×900`): todos los flujos A–G superados (`0` fallos, `0` desbordamientos horizontales ni recortes visuales).

<a id="adr-042"></a>

## ADR-042 — Persistencia local y portabilidad de la edición web (0.8.4)

**Decisión.** Un documento de configuración acotado a 1 MiB cabe en una sola entrada de `localStorage` cuando hay cuota disponible. Solo hace falta sustituir esa unidad. Web Locks serializa la comparación de revisiones y la escritura entre pestañas. Si la escritura falla, se conserva la entrada anterior. Las pestañas en conflicto mantienen cambios en memoria y permiten exportarlos.

**Límites.** El [formato v1](ARCHITECTURE.md#formato-uao-workspace-v1) se considera entrada no fiable incluso al abrir la copia local. Solo se instala un candidato construido mediante operaciones autorizadas. El contexto se vuelve a publicar como operador local sin importar procedencia histórica ni conceder identidad a los datos. Se conservan las versiones y la invalidación. Las tareas y su ejecución, los registros, el estado de proveedores y los borradores quedan fuera. El almacenamiento comparte el origen y carece de cifrado propio. La persistencia general del núcleo sigue aplazada.

## ADR-043 — Actores y vigencia en el espacio web (0.8.6)

Al publicar, actualizar o invalidar contexto, solo la ausencia de identificador selecciona al operador. Un identificador explícito requiere un agente activo antes de construir el sujeto y aplicar los permisos del núcleo. Esta validación local no autentica al llamante.

La vista contrasta cada recomendación registrada con `getEfficiencySummary` para esa tarea y el mismo operador. Conserva la última recomendación caducada como información histórica hasta la siguiente evaluación. Consultar la vigencia no ejecuta, cancela, omite ni reutiliza tareas.

<a id="adr-044"></a>

## ADR-044 — Guía progresiva, foco del inspector, legibilidad del grafo y cola en ejecución (0.8.7)

**Decisión.** Mantener la estructura de 5 pasos del recorrido web y descomponer el quinto paso (*Share context, then duplicate*) en 6 hitos internos sensibles al estado real (`publish`, `attach`, `readonly`, `run`, `duplicate`, `efficiency`), mostrando de forma prominente la acción siguiente y conservando la referencia completa plegada. *Show me where* revela contenedores `<details>` cuando es necesario sin mutar valores ni ejecutar acciones. La guía avanza al siguiente paso incompleto solo cuando el paso expandido transiciona genuinamente a completado, respetando inspección manual de pasos ya completados y el estado oculto.

En el Inspector, las navegaciones explícitas (*View result*, *View task*, *View matching task* y retorno a la tarea de origen) reinician el desplazamiento interno del panel, evitan saltos innecesarios si el panel ya es visible y mueven el foco de teclado al encabezado `#inspectorHeading`. En el grafo SVG, cada nodo combina truncado con elipsis (`getComputedTextLength` con respaldo determinista) y `<clipPath>` por nodo preservando texto completo en `<title>` y `aria-label`. En `BrowserWorkspaceEngine`, `task.started` notifica inmediatamente a los suscriptores y aísla errores del observador de tránsito, permitiendo mantener `Queue for later`, `Duplicate` y `Cancel` operativos mientras `Run task` y `Run` quedan deshabilitados durante una ejecución activa sin introducir un planificador automático.

<a id="adr-045"></a>

## ADR-045 — Paneles y selección en la Edición Web Pública (0.9.0)

El desplazamiento global, el grafo fijo y los anchos mínimos de controles con texto largo dificultaban acceder al inspector y permitían invadir otras tarjetas. `workspace-layout.js` organiza los controles existentes con Grid y Flexbox. En anchuras estrechas las vistas se sustituyen en el flujo. El diálogo nativo se reserva para las operaciones del espacio de trabajo.

El SVG se ajusta al contenedor. El arrastre invierte la transformación de pantalla. El zoom y las coordenadas mantienen el formato v1. La visibilidad de los paneles es transitoria. Solo una acción explícita permite enviar la salida al portapapeles. La interfaz conserva la evaluación de permisos y la ejecución en el núcleo. Una recomendación sigue siendo consultiva.

<a id="adr-046"></a>

## ADR-046 — Espacio de grafo extensible con cámara independiente, disposición jerárquica y calidad de interacción (0.9.1)

**27 de diciembre de 2026 · Implementada y verificada (`318/318` pruebas automatizadas + integridad Chromium A–AG y zoom nativo 100 %–200 %)**

### Contexto

La revisión manual de `0.9.0` en Chrome mostró cuatro fricciones principales en el lienzo de la Edición Web Pública: (1) el arrastre quedaba encerrado en el rectángulo fijo `1000×550` sin coordenadas negativas ni desplazamiento del fondo; (2) el SVG calculaba su ancho relativo al contenedor (`calc(min(100cqw, 100cqh * 1000 / 550) * var(--zoom))`), lo que encogía los nodos automáticamente al abrir paneles o al aumentar el zoom nativo del navegador; (3) los controles del pie (*Activity*, *Run summary*, contador de auditoría) y la marca UAO carecían de visibilidad interactiva suficiente y el acceso a *Copy result* solo vivía dentro del inspector de tarea; y (4) al completar los 5 pasos del recorrido, la guía mostraba simultáneamente `5 of 5 done` y `Next (6/6): Check reuse in Efficiency`.

### Decisión

1. **Cámara en coordenadas de mundo independiente (`dashboard/src/graph-layout.js` y `dashboard/src/graph-view.js`):**
   - El SVG `#network` ocupa siempre `100% × 100%` del contenedor `.graph` y proyecta `viewBox = "${cam.x} ${cam.y} ${viewportW / cam.zoom} ${viewportH / cam.zoom}"` manteniendo `1 unidad de mundo = cam.zoom px CSS`. Así, al aumentar el zoom nativo del navegador (100 %–200 %) o al abrir/cerrar paneles, los nodos nunca se encogen de forma inversa ni pierden su posición o escala elegida.
   - Se habilita desplazamiento libre por todo el espacio finito validado (`[-50000, 50000]`, incluidas coordenadas negativas), paneo de fondo, pellizco táctil, zoom anclado al puntero con rueda sin interceptar `Ctrl/Meta+rueda` ni atajos nativos del navegador, auto-paneo de borde al arrastrar, atajos de teclado accesibles (flechas, `+`, `-`, `0`, `F`) y controles diferenciados **Fit** (encuadra todos los nodos con margen para recuperar agentes fuera de pantalla) y **100%** (restablece el zoom al 100 % manteniendo el centro actual).
2. **Disposición jerárquica separada de permisos y delegación (`dashboard/src/graph-layout.js`):**
   - Orientación por defecto **izquierda a derecha (`lr`)** con alternativa **arriba a abajo (`tb`)**, ordenando el equipo de ejemplo en Nivel 0 (*Orchestrator*), Nivel 1 (*Designer*, *Frontend*, *Bug reviewer*) y Nivel 2 (*Backend*), con soporte para ciclos, múltiples padres, agentes desconectados, dimensiones variables y grafos grandes.
   - La jerarquía visual **nunca** se infiere de las rutas de comunicación (`directedRoutes`) ni crea permisos o delegación falsa en el núcleo: usa metadatos autoritativos de delegación solo si existen y, en su ausencia, pistas de presentación explícitas (`EXAMPLE_VISUAL_HIERARCHY`) o respaldo determinista sin reclamar procedencia de delegación.
   - Se conservan disposiciones manuales independientes por orientación (`lr` y `tb`) y la acción explícita **Auto-arrange** solo reorganiza la orientación activa sin alterar políticas ni auditoría.
3. **Compatibilidad hacia atrás en `uao-workspace` v1 (`dashboard/src/workspace-file.js`):**
   - Se mantiene `format: "uao-workspace"`, `version: 1` sin ruptura de esquema. Se amplían los límites validados de coordenadas enteras (`[-50000, 50000]`) y zoom (`[0.1, 2.5]`) sin recortar posiciones heredadas, y se admite el objeto opcional aditivo `view` (`orientation`, `camera`, `layouts`) con lista cerrada de campos y validación estricta. Los archivos v1 de `0.8.4–0.9.0` sin `view` se importan intactos.
4. **Legibilidad de conexiones, navegación, copia de resultados, guía y protección de auditoría:**
   - `dashboard/src/geometry.js` distribuye puertos por cara del nodo, evita obstáculos en espacio de mundo sin límites `VIEWBOX`, separa carriles paralelos y evita solapamientos de etiquetas; los marcadores SVG pasan a flechas rellenas diferenciadas por estado. Además, `GraphView` aplica resaltado semántico incremental al pasar el puntero, enfocar por teclado o seleccionar un agente (entrante azul, saliente verde, bidireccional morado) derivado estrictamente de los permisos dirigidos reales, elevando las aristas activas en el orden de pintado SVG, atenuando el resto y mostrando la clave contextual en la leyenda solo durante el resaltado, sin reconstruir el grafo ni mutar estado/auditoría.
   - La marca **UAO** en cabecera vuelve a la vista **Graph** sin reiniciar estado ni borradores; **Activity** y **Run summary** adoptan botones claros con iconos y separación visual; el contador de decisiones de auditoría en el pie navega directamente al registro en **Efficiency** reutilizando `_snap()` sin generar nuevas entradas de auditoría.
   - **Copy result** se reutiliza de forma segura en tarjetas de tarea completada, notificaciones de resultado, inspector de tarea e inspector de agente (último resultado), con respaldo manual en caso de portapapeles denegado.
   - La guía completada muestra un estado compacto inequívoco (`5 of 5 done · Complete`, sin `Next (6/6)`), mantiene revisables todos los pasos, ofrece acceso directo a **Efficiency** y nunca ejecuta automáticamente copias en cola.
   - Todas las operaciones puramente visuales reutilizan la instantánea en caché (`_snap()`) sin invocar `getSnapshot()` ni añadir decisiones al registro de permisos.

### Consecuencias

- Se difieren explícitamente para `0.9.2` los paneles redimensionables con divisores arrastrables tipo IDE, acoplamiento avanzado y preajustes de distribución; la cámara independiente basada en `ResizeObserver` queda preparada para contenedores de tamaño dinámico.

<a id="adr-047"></a>

## ADR-047 — Espacio de trabajo acoplable y redimensionable en la Edición Web Pública (0.9.2)

**27 de diciembre de 2026 · Implementada y verificada (`324/324` pruebas automatizadas + integridad Chromium A–AM, zoom `100%–200%` e inspección visual de 10 capturas)**

### Contexto

Tras consolidar la identidad visual (`0.9.0`) y el lienzo extensible con cámara independiente (`0.9.1`), la Edición Web Pública mantenía una ubicación rígida de paneles (banco de trabajo a la izquierda, inspector a la derecha, operaciones abajo y matriz de permisos sustituyendo al grafo). Para flujos de trabajo reales de inspección y coordinación multiagente, los usuarios necesitan reorganizar paneles en pestañas o vistas simultáneas, redimensionar zonas y divisiones internas y conservar su disposición sin afectar el dominio ni el grafo central.

### Decisión

1. **Modelo de estado acotado y puro (`dashboard/src/dock-layout-model.js`):**
   - Se introduce un modelo explícito separado de la lógica de dominio y de `web-workbench.js` que gobierna 3 zonas (`left`, `right`, `bottom`) alrededor del grafo central fijo y 8 paneles con identificadores estables (`tasks`, `agents`, `context`, `permissions`, `efficiency`, `inspector`, `activity`, `summary`). La cabecera y la barra lateral de navegación permanecen fijas en su rol estructural.
   - Se imponen invariantes deterministas mediante `normalizeDockLayout`: pertenencia única de cada panel, eliminación automática de grupos vacíos, respaldo determinista de `activeTab`, cota de hasta 3 grupos por zona (apilados verticalmente en `left`/`right` y lado a lado en `bottom`), normalización de proporciones (`>= 0,18`) y límites de tamaño (`min`/`max`) que garantizan siempre un área usable para el grafo central.
   - Se conservan ubicaciones preferidas (`panelPrefs`) al cerrar un panel para que reabrirlo desde la navegación o los controles existentes respete la zona elegida por el usuario sin duplicar ni reubicar paneles abiertos.
2. **Interacciones fluidas y accesibles (`dashboard/src/dock-interactions.js` y `dashboard/src/workspace-layout.js`):**
   - Arrastrar y soltar desde pestañas y cabeceras con umbral de 6 px, vista previa diferenciada de inserción de pestaña frente a división de grupo, zonas de borde para zonas vacías y cancelación segura ante `Escape`, `pointercancel`, pérdida de captura/foco, cambio de tamaño de ventana o destinos inválidos (sin ventanas flotantes ni reemplazo del grafo).
   - Alternativa accesible sin arrastre mediante menú compacto `⋯` (`role="menu"` con navegación por flechas y restauración de foco) en cada grupo de paneles para mover, agrupar en pestañas, dividir, cerrar o restablecer.
   - Divisores `role="separator"` para bordes de zona y divisiones internas con arrastre mediante `requestAnimationFrame`, ajuste por teclado (flechas, `Shift+flechas`, `Home`/`End`, `0`/`Enter`) y doble clic para restablecer tamaño.
   - Los 8 contenedores de contenido persisten en el DOM (estacionados cuando están cerrados) para preservar entradas sin guardar, borradores, selecciones y desplazamiento al cambiar de pestaña o mover paneles. `GraphView` bloquea gestos de puntero mientras hay arrastre o redimensionado de paneles activos.
3. **Persistencia independiente y validación estricta (`uao.public.workspace.layout.v1`):**
   - Las preferencias visuales se almacenan en `localStorage` bajo `uao.public.workspace.layout.v1` (`format: "uao-layout"`, `version: 1`, máx. 16 KiB), completamente separadas de `uao.public.workspace` y del esquema portable `uao-workspace` v1.
   - Nunca se persisten tareas, borradores, contexto compartido, credenciales, configuración de proveedor, estado de arrastre ni selecciones de agente (al recargar con el Inspector abierto, este muestra un estado neutro sin selección).
   - Cualquier registro corrupto, de versión desconocida, con campos inesperados o con errores de acceso/cuota se recupera de forma segura al diseño por defecto sin modificar los datos del espacio de trabajo.
   - **Reset layout** (disponible en el pie de escritorio, en cada menú `⋯` y como **Reset panel layout** en el diálogo **Workspace**) restaura la disposición visual por defecto sin tocar agentes, tareas, resultados, contexto, permisos ni coordenadas del grafo.
4. **Proyección responsiva no destructiva:**
   - `computeEffectiveZoneLayout` calcula en tiempo real la proyección efectiva (`desktop`, `compact-desktop` y `mobile` `<= 800 px`) a partir de las dimensiones reales del contenedor sin sobrescribir las dimensiones preferidas de escritorio, que se recuperan intactas al volver a ensanchar la ventana.
   - Todos los estilos quedan encapsulados bajo `.web` para preservar sin cambios `DashboardController` y el Control Center local.

### Consecuencias

- Las operaciones de acoplamiento, pestañas, división y redimensionado producen cero escrituras en `uao.public.workspace`, cero entradas adicionales en `PermissionAuditLog`, cero ejecuciones de tareas y preservan intactas las coordenadas de agentes y la cámara del grafo.
- Quedan fuera de alcance ventanas flotantes/desacopladas, perfiles con nombre, temas personalizables y cambios en proveedores o motor de tareas.

---

## ADR-048 — Demostración interactiva de valor de producto y eficiencia en la Edición Web Pública (UAO 0.9.3)

- **Estado:** Aceptada e implementada (`feature/efficiency-demo-0.9.3`).
- **Contexto:** Hasta `0.9.2`, la Edición Web Pública ya ejecutaba el núcleo real de UAO en navegador y disponía de una guía progresiva de 5 pasos y un botón de reproducción automática en lote (`Auto-play demo`), pero faltaba un recorrido interactivo, paso a paso, repetible y seguro que demostrara de forma inmediata la propuesta de valor de UAO (calidad de desarrollo por token consumido mediante permisos deterministas, contexto compartido versionado y detección consultiva de redundancia) sin sustituir silenciosamente el espacio de trabajo del usuario ni inventar ahorros de tokens.
- **Decisión:**
  1. **Integración en la guía progresiva existente (`#uaoGuide`):** Añadir el modo `demo` (**Interactive value demo**) dentro del componente existente de guía en lugar de crear un segundo tutorial competidor o banners permanentes, manteniendo la guía opcional y ocultable.
  2. **Capa de presentación sin modificar `src/core/`:** Implementar el controlador de 5 etapas en `dashboard/src/value-demo.js` (empaquetado en `demo/` mediante `dashboard/scripts/build-demo.mjs`) consumiendo exclusivamente la API pública de `BrowserWorkspaceEngine` (`publishContext`, `updateContext`, `createTask`, `sendAgentMessage`, `getSnapshot`). No se modifica el núcleo, los contratos ni las dependencias de runtime (0 dependencias).
  3. **Protección explícita de datos del usuario y preservación del acoplamiento:** Detectar datos existentes en el espacio de trabajo (`_hasUserWorkspaceData`: tareas, contexto, agentes modificados, revisiones de política, nodos movidos o borradores en formularios) y mostrar una confirmación explícita en línea (`#demoSafeConfirm`) con **Export workspace first**, **Start demo (replace workspace)** y **Keep my workspace**. Ninguna acción de inicio o repetición (**Replay demo**) modifica `uao.public.workspace.layout.v1` ni la disposición personalizada de paneles acoplables.
  4. **Honestidad de simulación y medición:** Etiquetar explícitamente en cada paso y en el panel **Efficiency** qué es real en el núcleo en navegador (`TaskEngine`, `PermissionEngine` + auditoría HMAC-SHA256, `SharedContextStore`, `EfficiencyEngine` consultivo con `applied: 0`, duraciones medidas con reloj del navegador), qué es simulado (`BrowserSimulatedProvider`) y qué permanece honestamente en `Unknown` (tokens reales, coste, cuota, actividad humana efectiva y ahorro medido de tokens).
- **Consecuencias y límites:**
  - La demostración es repetible, compatible con escritorios y móviles (`390–1440` px) y con disposiciones personalizadas de paneles acoplables, y deja intactos los 324 tests previos más 4 nuevas pruebas unitarias/integración (`328` totales) y 3 nuevos escenarios en Chromium (`A–AP`).
  - La inferencia sigue siendo determinista simulada en navegador; los ahorros reales de tokens solo podrán medirse en fases posteriores cuando existan proveedores reales con telemetría verificable de consumo.

---

<a id="adr-049"></a>

## ADR-049 — Auditoría de seguridad, privacidad, documentación definitiva y preparación de publicación (UAO 0.9.4)

- **Fecha:** 2026-12-29
- **Estado:** Aceptada e implementada (`feature/release-readiness-0.9.4`).
- **Contexto:** Tras superar la verificación visual del propietario sobre `0.9.3` y su hotfix de contexto histórico (`1d3bbf5`), era necesario realizar una auditoría basada en evidencia de seguridad, privacidad, historial Git, licencias, documentación bilingüe, activos visuales reales y preparación estática de GitHub Pages antes del hito público `1.0.0`.
- **Decisión:**
  1. **Correcciones de seguridad y regresiones confirmadas:**
     - Corregir en `src/control-center/local-server.ts` la construcción de URL para IPv6 loopback (`host === "::1"` -> `http://[::1]`) y añadir `/src/graph-layout.js` a `STATIC_ASSET_ALLOWLIST` para restaurar la carga completa del Control Center local tras `0.9.1`.
     - Endurecer en defensa en profundidad `BrowserWorkspaceEngine` reservando `"prototype"` como identificador de trabajador y validando `addAgent.description` con `containsKnownSecret`, y endurecer `decodeDockLayout` en `dashboard/src/dock-layout-model.js` rechazando claves inesperadas (incluido `__proto__`) dentro de `zones` y `panelPrefs`.
  2. **Separación explícita de fronteras y documentación definitiva:**
     - Documentar en `SECURITY.md`, `README.md` y `README_ES.md` la distinción explícita entre el modelo funcional de políticas en cliente de la Edición Web Pública y una frontera de seguridad real del host, manteniendo sin cambios el estado pendiente de licencia (`ADR-007`, `private: true`, `UNLICENSED`) hasta confirmación del propietario.
     - Sustituir placeholders y comentarios de borrador del `README.md` por activos visuales reales (banner SVG `docs/assets/uao-banner.svg` y 3 capturas reales en Chrome de la Edición Web Pública) y añadir `CHANGELOG.md`, `docs/RELEASE_NOTES_0.9.4.md` y `docs/PUBLISHING.md`.
- **Consecuencias y límites:**
  - Cero nuevas dependencias de runtime, cero cambios de arquitectura y cero publicaciones o cambios de visibilidad ejecutados automáticamente.
  - Quedan pendientes de decisión y autorización expresa del propietario antes de `1.0.0`: selección y aplicación de licencia open source (`Apache-2.0` recomendada o `MIT` como alternativa), decisión sobre los correos personales presentes en metadatos del historial Git existente, actualización de metadatos de `package.json`, y activación de GitHub Pages bajo `/universal-agent-orchestrator/`.

---

<a id="adr-050"></a>

## ADR-050 — Licencia Apache-2.0, preparación del lanzamiento open source 1.0.0, CI y GitHub Pages

- **Fecha:** 2026-12-29
- **Estado:** aceptada e implementada (`feature/release-1.0.0`, pendiente de autorización final de publicación)
- **Contexto:** Tras cerrar la auditoría de seguridad y preparación `0.9.4` ([ADR-049](#adr-049)), era necesario formalizar la licencia open source definitiva (cerrando [ADR-007](#adr-007)), preparar los archivos de salud del repositorio, configurar CI y despliegue estático seguro en GitHub Pages, y documentar un plan reversible de remediación de privacidad del historial Git antes de exponer el repositorio públicamente.
- **Decisión:**
  1. **Licencia Apache-2.0 y metadatos del paquete:** Adoptar el texto oficial completo y sin modificaciones de **Apache License, Version 2.0** (`LICENSE`), documentar la auditoría real de dependencias de desarrollo y la ausencia de redistribución de terceros (`THIRD_PARTY_NOTICES.md`, sin archivo `NOTICE` al no existir redistribución que lo requiera), y actualizar `package.json` y `package-lock.json` a `version: "1.0.0"`, `license: "Apache-2.0"`, `repository`, `homepage` y `bugs`, manteniendo `private: true` para impedir publicaciones accidentales en npm (sin implicar control de visibilidad en GitHub).
  2. **Documentación bilingüe minimalista, identidad visual aprobada y salud comunitaria:** Rediseñar `README.md` y `README_ES.md` como páginas de aterrizaje concisas integrando los activos visuales definitivos aprobados por el propietario (`docs/assets/uao-logo.svg` para tema oscuro, `docs/assets/uao-logo-on-light.svg` para tema claro y respaldo, `docs/assets/uao-workspace-preview.png` como captura principal, y `docs/assets/uao-social-preview.png` listo para carga manual en GitHub; conservando intactos los archivos previos de `docs/assets/`), mover los procedimientos avanzados a `DEVELOPMENT.md`, añadir `CODE_OF_CONDUCT.md` y `CONTRIBUTING.md`, ampliar `SECURITY.md` con reporte privado en GitHub y límites explícitos de Secret Scanning / Push Protection, y crear plantillas válidas en `.github/` (`ISSUE_TEMPLATE/`, `PULL_REQUEST_TEMPLATE.md`, `release.yml`, `dependabot.yml`).
  3. **CI con privilegios mínimos y GitHub Pages manual inicial:** Añadir `.github/workflows/ci.yml` (`contents: read`, acciones oficiales fijadas por SHA de commit, verificación de cero dependencias de runtime, build, typecheck, `npm test`, regeneración determinista de `demo/`, pruebas del dashboard y suite Chromium `A–AP`) y `.github/workflows/pages.yml` restringido a `main` y activado inicialmente solo mediante `workflow_dispatch` para publicar únicamente `demo/` tras superar la verificación completa del mismo commit.
  4. **Privacidad previa a publicación:** Mantener bloqueada la publicación pública hasta que el propietario apruebe y ejecute (o acepte explícitamente el riesgo de) el plan reversible de remediación de metadatos de correo del historial Git documentado en `docs/PUBLISHING.md`, sin reescribir historial ni modificar ajustes remotos de forma automática.
- **Consecuencias y límites:**
  - Cero nuevas funcionalidades de producto, cero dependencias de runtime y preservación íntegra de las `332` pruebas automatizadas y los `42` escenarios Chromium (`A–AP`).
  - Los flujos de GitHub Actions, las insignias públicas de CI/Pages, la activación de GitHub Pages, Private Vulnerability Reporting y la carga manual del Social Preview (`docs/assets/uao-social-preview.png`) en GitHub permanecen pendientes de verificación tras la publicación autorizada.
