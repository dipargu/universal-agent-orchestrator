# Roadmap

## Reglas

- Cada fase requiere autorización explícita antes de comenzar.
- No se avanza con build, typecheck o tests en rojo.
- Las estimaciones de tiempo se omiten hasta disponer de datos reales.
- Las fases pueden reordenarse si una dependencia técnica lo exige, dejando registro en `docs/DECISIONS.md`.

## Fase 0.1 — Fundación (completada)

**Objetivo:** dejar un repositorio compilable, testeable y documentado, sin lógica de negocio.

Entregables:

- TypeScript estricto, ESM y scripts npm.
- Contratos `Task`, `Agent`, `Provider`, `TaskResult` y `Event`.
- Pruebas de estructura y contratos.
- `README.md`, `AGENTS.md` y documentación en `docs/`.
- Cero dependencias de runtime.

**Criterio de salida:** `npm run build`, `npm run typecheck` y `npm test` pasan; no hay secretos ni integraciones.

## Fase 0.2 — Motor de tareas en memoria (completada)

**Objetivo:** ejecutar tareas con agentes y proveedores simulados dentro de un proceso.

Entregables completados:

- Registros en memoria de tareas, agentes y proveedores con detección de duplicados y protección frente a mutaciones.
- Máquina de estados de tareas con transiciones explícitas y estados terminales inmutables.
- `TaskEngine` con una ejecución simultánea por instancia, cancelación cooperativa (`AbortSignal`) y gestión de errores.
- Eventos mínimos de ciclo de vida con orden por tarea y aislamiento de observadores.
- Pruebas automatizadas con dobles locales deterministas, sin red ni dependencias de runtime.

**Criterio de salida:** `npm run build`, `npm run typecheck` y `npm test` pasan; flujo completo con proveedor de prueba, errores controlados y eventos verificados.

Nota de alcance: el orquestador automático, el bus de eventos general y el `MockProvider` reutilizable se difirieron explícitamente; no forman parte de esta fase.

## Fase 0.3 — MockProvider reutilizable (completada; adaptador real no autorizado)

**Objetivo:** consolidar un `MockProvider` reutilizable y, solo con autorización específica, evaluar un primer adaptador real gratuito o local.

Entregables completados:

- `MockProvider` determinista y configurable (éxito, fallo, excepción, retraso, cancelación cooperativa, escenario que ignora `AbortSignal` y respuestas tardías) sin red, créditos ni dependencias.
- Reloj inyectable y registro congelado de invocaciones para pruebas.
- Pruebas unitarias e integración reutilizables sobre el flujo `Task → Provider → TaskResult → Event`.
- Documentación actualizada.

Pendiente y no autorizado:

- Evaluación e integración de un primer adaptador real (OpenCode, Codex CLI, Antigravity u otro proveedor autorizado).
- Requisitos previos para un adaptador real: autorización explícita, política de secretos y permisos, y manejo de timeouts, cancelación y cuota.

**Criterio de salida:** `MockProvider` reutilizable probado y `build`/`typecheck`/`test` en verde; cualquier adaptador real solo tras autorización expresa y sin coste no autorizado. El criterio del mock se cumple; la parte de adaptador real permanece fuera de alcance.

## Fase 0.4-A — Permisos y enforcement (PA-1 y PA-2 implementados; validación manual pendiente)

**Objetivo:** contratos y motor determinista de permisos, más encapsulación de registros y frontera central de autorización en `TaskEngine`.

Entregables:

- Contratos `Subject`, `Action`, `Resource`, `Effect`, `Policy` y `PermissionDecision`.
- `PermissionEngine` con denegación por defecto, precedencia `deny` sobre `allow`, especificidad, validación y motivos verificables, sin LLM ni dependencias.
- Registros mutables internos, vistas de solo lectura y métodos públicos de `TaskEngine` con autorización previa.
- Pruebas de denegación por defecto, permisos explícitos, conflictos, recursos y agentes no autorizados, suplantación, acceso a registros internos y bypass de transiciones.
- Documentación actualizada (ADR-018 y ADR-019).

**Criterio de salida:** `npm run build`, `npm run typecheck` y `npm test` ejecutados manualmente en verde. No se afirma su resultado hasta la ejecución.

## Fase 0.4-B — Ampliaciones de seguridad (no autorizada)

- PA-3 a PA-6 de la propuesta de seguridad.
- Auditoría persistente de acciones y secretos.
- Autorización de lecturas.
- Otras ampliaciones de aislamiento no incluidas en 0.4-A.

## Fase 0.5 — Persistencia y memoria (no autorizada)

- Persistencia de tareas, resultados y eventos.
- Memoria de contexto con límites y caducidad.
- Migraciones y recuperación tras reinicio.

## Fase 0.6 — Servidor MCP (no autorizada)

- Exposición de operaciones del núcleo mediante MCP.
- Autenticación y permisos.
- Compatibilidad con clientes oficiales.

## Fase 0.7 — Métricas y observabilidad (no autorizada)

- Duración, tokens, errores y reintentos por agente/proveedor.
- Trazas correlacionadas por tarea.
- Exportación de métricas.

## Fase 0.8 — Dashboard (no autorizada)

- Visualización de agentes como nodos y eventos en tiempo real.
- Estado de tareas y consumo.
- Solo lectura sobre el bus de eventos; sin lógica de negocio.

## Fase 1.0 — MVP (no autorizada)

- Flujo multiagente estable con al menos dos proveedores.
- Permisos, memoria y métricas mínimas.
- Documentación de instalación y operación.
- Decisión de licencia y preparación open source.

## Backlog no comprometido

- Integración con ChatGPT y Gemini mediante interfaces oficiales.
- FreeLLMAPI.
- Empaquetado para Windows.
- Orquestadores alternativos y estrategias de delegación.
- Publicación open source y gobernanza.
