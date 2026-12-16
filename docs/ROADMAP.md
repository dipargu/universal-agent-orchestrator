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

## Fase 0.2 — Núcleo en memoria (siguiente, no autorizada)

**Objetivo:** ejecutar tareas con agentes simulados dentro de un proceso.

Alcance propuesto:

- Registro de agentes y proveedores en memoria.
- Motor de tareas con transiciones de estado válidas.
- Interfaz de orquestador y una implementación simple (selección por rol/tier).
- Bus de eventos síncrono o asíncrono mínimo.
- Adaptador de prueba (fake provider), sin red.
- Pruebas de integración del flujo `Task → Provider → TaskResult → Event`.

**Criterio de salida:** flujo completo con proveedor falso, errores controlados y eventos verificados; sin dependencias externas.

## Fase 0.3 — Primer adaptador real (no autorizada)

**Objetivo:** conectar un único proveedor autorizado, preferentemente gratuito y local.

Candidatos a evaluar: OpenCode, Codex CLI, Antigravity u otro proveedor autorizado.

Requisitos previos:

- Autorización explícita del proveedor y del usuario.
- Política de secretos y permisos definida.
- Manejo de timeouts, cancelación y errores de cuota.

**Criterio de salida:** una tarea real ejecutada de extremo a extremo con trazabilidad y sin coste no autorizado.

## Fase 0.4 — Permisos y seguridad (no autorizada)

- Modelo deny-by-default.
- Políticas por agente, tarea y proveedor.
- Auditoría de acciones y secretos.
- Pruebas de aislamiento.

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
