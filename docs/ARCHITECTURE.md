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

## 3. Estado actual (Fase 0.1)

La fundación contiene únicamente contratos y tooling. No hay runtime de orquestación.

```text
src/
├── contracts/
│   ├── common.ts       IDs e instantes ISO 8601
│   ├── task.ts         Task, TaskStatus, TaskPriority
│   ├── agent.ts        Agent, AgentRole, AgentTier
│   ├── provider.ts     Provider (interfaz de adaptador)
│   ├── task-result.ts  TaskResult, TaskError, TokenUsage
│   ├── event.ts        Event, EventType
│   └── index.ts        Re-exportación type-only
└── index.ts            Punto de entrada público
```

Regla de dependencias actual: `contracts` no importa nada fuera de `contracts`; `src/index.ts` solo re-exporta tipos.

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
| `Task` | `id`, `description`, `status`, `priority`, `createdAt`, `parentId?`, `assignedAgentId?` | Unidad de trabajo; admite jerarquía por `parentId`. |
| `Agent` | `id`, `name`, `providerId`, `role`, `tier`, `enabled` | `role`: orchestrator/worker; `tier`: free/premium. |
| `Provider` | `id`, `name`, `execute(task, agent)` | Frontera única con APIs/CLIs externas. |
| `TaskResult` | `taskId`, `agentId`, `status`, `output`, `error`, `startedAt`, `finishedAt`, `usage?` | Resultado normalizado; `output`/`error` según estado. |
| `Event` | `id`, `type`, `timestamp`, `taskId?`, `agentId?`, `payload` | Inmutable; `payload` genérico. |

Convenciones:

- IDs como `string` opacos (sin formato impuesto todavía).
- Fechas como `IsoTimestamp` (ISO 8601 UTC).
- Propiedades `readonly`: los contratos describen datos inmutables en tránsito.
- Sin clases ni lógica en los contratos; la validación en runtime llegará con las fronteras de ejecución.

## 6. Flujo previsto

1. Se crea una `Task` en estado `pending`.
2. El orquestador elige un `Agent` habilitado según rol, nivel y capacidades futuras.
3. El `Provider` del agente ejecuta la tarea y devuelve un `TaskResult`.
4. El motor actualiza el estado y publica `Event`s (`task.created`, `task.started`, ...).
5. Métricas y dashboard consumen eventos; la memoria persiste contexto si está habilitada.

Nada de este flujo está implementado en la Fase 0.1.

## 7. Evolución

- **Persistencia:** empezar en memoria; añadir SQLite solo si se justifica.
- **Proveedores:** un adaptador por proveedor, sin lógica compartida implícita.
- **Permisos:** deny-by-default en acciones externas.
- **Memoria:** separar contexto de tarea de conocimiento persistente.
- **Dashboard:** consumidor de eventos, nunca fuente de verdad.
- **MCP:** interfaz oficial sobre el núcleo, sin duplicar reglas.

## 8. Fuera de alcance (Fase 0.1)

Dashboard, integraciones reales, FreeLLMAPI, claves API, modelos de pago, MCP, memoria, permisos de runtime, persistencia y publicación.
