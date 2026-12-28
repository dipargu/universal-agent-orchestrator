# Universal Agent Orchestrator (UAO)

[English](./README.md) · **Español**

**Más calidad de desarrollo por token consumido, no más agentes haciendo ruido en paralelo.**

Universal Agent Orchestrator es una capa de orquestación open source y agnóstica de proveedor para coordinar ejecutores de desarrollo (como Codex y Antigravity CLI) con permisos explícitos, contexto compartido y control real del trabajo redundante.

> **Estado actual** — Hito `0.9.3` de la Edición Web Pública (demostración interactiva de valor de producto y eficiencia). Pasaron 258 pruebas del núcleo y 70 del dashboard (328 en total), más la aceptación en Chromium A–AP (`320–1920` px CSS, acoplamiento, divisiones, redimensionado, recarga real, zoom `100%–200%` y demostración interactiva de 5 etapas) bajo `/universal-agent-orchestrator/`. Quedan pendientes la validación independiente con personas, la elección de licencia open source y el despliegue en GitHub Pages.
> **Meta actual:** MVP open source con edición web pública funcional para **Hack Club Clanker** antes del **31 de diciembre de 2026** (presupuesto adicional: 0 €; publicación en GitHub Pages pendiente de despliegue en la URL prevista `https://dipargu.github.io/universal-agent-orchestrator/`).

---

## Por qué existe UAO

Lanzar muchos agentes a la vez suele multiplicar el gasto de tokens, repetir lecturas del mismo repositorio y diluir el control sobre qué puede tocar cada agente.

UAO parte de la idea opuesta:

- **Un ejecutor por defecto; delegación solo si suma.** Si una tarea se resuelve mejor en un solo hilo, no se fragmenta.
- **Ejecutores intercambiables.** El núcleo habla contra un contrato `Provider`; cambiar entre Codex, Antigravity CLI o un mock offline no cambia la lógica de orquestación.
- **Permisos deterministas, sin LLM de por medio.** Toda acción mutante, lectura, suscripción a eventos y consulta de auditoría pasa por reglas `allow`/`deny` con denegación por defecto y registro en auditoría acotada.
- **Contexto compartido y eficiencia.** El núcleo mide duraciones y consumo declarado, y detecta trabajo redundante de forma determinista sin inventar ahorros de tokens.

---

## Qué funciona hoy vs. qué viene en el MVP

### Implementado y probado hoy (hasta 0.9.3)

- **Contratos type-only estrictos** en TypeScript (`Task`, `Agent`, `Provider`, `TaskResult`, `Event`, permisos `Subject`, `Action`, `Resource`, `Effect`, `Policy`, `PermissionDecision`, auditoría `PermissionAuditEntry`/`PermissionAuditSnapshot` y contexto compartido `ContextKind`, `ContextContent`, `ContextReference`, `ContextProvenance`, `ContextRecord`, `TaskContextReferenceStatus`).
- **Motor determinista de permisos (`PermissionEngine`):** deny-by-default, precedencia de `deny` sobre `allow`, especificidad de patrones, frontera de confianza validada para `Subject` y motivos verificables, sin LLM ni dependencias externas.
- **Núcleo en memoria endurecido (`TaskEngine`):** máquina de estados explícita (`pending → queued → running → succeeded | failed | cancelled`), ejecución de una tarea a la vez, timeouts configurables y cancelación cooperativa con `AbortSignal`, distinción entre finalización lógica y detención efectiva (`draining` + `recoverExecutionSlot`), separación entre permisos de operación y lectura en respuestas/errores, eventos ordenados con observadores aislados y filtrados por permiso, estabilidad ante fallos de reloj/IDs durante la ejecución, redacción centralizada de secretos y límites de tamaño para salidas y errores.
- **Contexto compartido (0.5-A-R).** El motor ofrece versiones por ámbito, control optimista (`expectedVersion`), invalidación, referencias de tareas con indicador `stale`, eventos estructurales y auditoría opaca. Las vistas filtran los vínculos por lector. Cada escritura prepara la respuesta y el evento antes de cambiar el estado en memoria.
- **Telemetría interna (0.5-B).** `TaskEngine` ofrece `getTaskTelemetry`, `getExecutionMetrics` y `getScopeTelemetry` con permisos y cobertura por lector. Distingue duración, ocupación y tokens declarados. Identifica las simulaciones y mantiene actividad efectiva, coste y cuota en `unknown`. Sin servicios externos ni envío de heartbeats.
- **Detección de redundancia (0.5-C).** `evaluateEfficiency` recomienda, sin aplicarlo, si una tarea duplica trabajo en curso o si existe un resultado reutilizable, solo por equivalencia exacta declarada y con permisos. `getEfficiencySummary` separa trabajo ejecutado, pendiente y cancelado sin invocación. No hay ahorro medido: `savings` es `unknown`.
- **Registros encapsulados y auditoría en memoria:** los registros mutables, el almacén de contexto y el registro acotado de auditoría (`allow`/`deny` minimizado con referencias opacas por instancia) son privados del motor; el exterior solo consume vistas congeladas de solo lectura autorizadas por `Subject`.
- **`MockProvider` determinista y offline:** simula éxito, fallo controlado, excepciones, latencia, cancelación cooperativa y respuestas tardías, con reloj inyectable y registro congelado de invocaciones.
- **Primer adaptador real ACP (`AcpProvider`) y puente restringido Windows-a-WSL2 (`AntigravityWslSmokeProvider`):** cliente ACP v1 mínimo sobre `stdio` sin dependencias externas, denegación `fail-closed` de permisos/herramientas, procedencia explícita `"real"` vs. `"simulated"` (ADR-036) y puente opt-in hacia el entorno aislado WSL2 (`Ubuntu` / `uaosmoke`) con preflight de aislamiento, liquidación conservadora de procesos y contención `single-flight` verificada en 0.7.2 (ADR-038).
- **Edición Web Pública Funcional estabilizada (`0.8.0` / `0.8.1`, `src/browser/`, `dashboard/` y `demo/`):** ejecuta en el navegador el núcleo auténtico de UAO (`TaskEngine`, `PermissionEngine`, `SharedContextStore`, `TelemetryLog`, `EfficiencyEngine` y `PermissionAuditLog` con referencias opacas HMAC-SHA256 sobre Web Crypto CSPRNG vía `src/core/platform.browser.ts`) con un proveedor determinista simulado (`BrowserSimulatedProvider`), gestión interactiva de agentes/tareas/permisos/contexto compartido, detección consultiva de redundancia y dos modos de inicio (*Try example workflow* y *Start empty workspace*). Los permisos en cliente modelan con fidelidad la evaluación de políticas de la sesión de navegador sin presentarse como frontera de seguridad del host frente a quien controla su propio navegador. Totalmente estática con rutas relativas `./` verificadas bajo `/universal-agent-orchestrator/` y `file://`, sin backend, sin claves y sin código de Node.js ni proveedores reales en el bundle.
- **Control Center local (`src/control-center/`, modo `LOCAL`):** servidor HTTP local vinculado exclusivamente a loopback con autenticación Bearer + CSRF conectando el dashboard local a `TaskEngine` y `PermissionEngine`, estrictamente separado de la edición web pública `demo/`.
- **Cero dependencias de runtime**. Las pruebas usan `node:test`.

### Capacidades: Edición Web Pública (navegador) vs. Entorno Local (Node.js)

| Capacidad | Edición Web Pública (`demo/`, navegador) | Entorno Local (`src/control-center/`, Node.js) |
|---|---|---|
| `TaskEngine` y máquina de estados | Real en navegador | Real en proceso local |
| `PermissionEngine` y `PermissionAuditLog` | Real (Web Crypto CSPRNG + RFC 2104 HMAC-SHA256) | Real (`node:crypto` + `isProxy`) |
| Gestión dinámica de agentes y permisos dirigidos | Guardado local y exportación JSON | Definida por el host local |
| Contexto compartido, versiones e invalidación | Versiones de texto reconstruidas al abrir | Real en memoria del núcleo |
| Detección consultiva de redundancia (`EfficiencySummary`) | Real (`applied: 0`, `savings: unknown`) | Real en el núcleo |
| Telemetría de duración | Real (`performance.now()` del navegador) | Real (`node:perf_hooks`) |
| Inferencia / ejecución de tareas | **Simulada determinista** (`BrowserSimulatedProvider`, sin red) | `MockProvider` local y frontera opt-in WSL2/ACP |
| Tokens, coste, cuota y actividad humana | `Unknown` (sin invención) | `Unknown` salvo fuente verificable |
| Acceso a archivos locales, terminal o credenciales | Solo archivos JSON de espacio elegidos por el usuario | Restringido al host autorizado |

### Guardado y traslado del espacio web (0.8.4)

En **Workspace**, **Saved** confirma la escritura en este navegador y origen (protocolo, dominio y puerto). Espera a que termine **Unsaved** antes de cerrar. Usa HTTPS o un servidor en bucle local con Web Locks. En `file://`, modo privado o con almacenamiento bloqueado, la disponibilidad y la duración pueden variar. Borrar los datos del sitio elimina la copia. No hay sincronización ni garantía de recuperación tras un cierre brusco.

- **Export workspace** descarga `uao-workspace.json` sin cifrar. Incluye equipo, posiciones, rutas aplicadas, acceso al contexto, zoom, visibilidad de la guía y todas las versiones del texto, incluso las invalidadas. El contenido puede ser sensible. No introduzcas secretos y revisa el archivo antes de compartirlo.
- **Import workspace** valida el archivo y muestra un resumen. **Cancel** o Escape conserva el espacio activo. **Replace workspace** inicia una sesión nueva. El operador local vuelve a publicar las versiones e invalidaciones. Se descartan autores originales, fechas, etiquetas, referencias a tareas y motivos de invalidación.
- **Reset workspace → Confirm reset** recupera el equipo inicial y la bienvenida. Las tareas, borradores, resultados, pasos del recorrido, permisos sin aplicar, selecciones, filtros, actividad, auditoría y métricas duran solo la sesión. No se reanuda trabajo al abrir.
- **Conflict** bloquea la escritura de la pestaña desactualizada. Exporta tus cambios antes de recargar. **Save failed** conserva el guardado anterior. Libera espacio o revisa permisos y vuelve a editar. Ante **Restore failed**, la aplicación deja intacto el registro ilegible y permite trabajar en memoria. Solo una importación o un reinicio confirmados permiten sustituirlo.

Consulta el [formato JSON y sus límites](docs/ARCHITECTURE.md#formato-uao-workspace-v1).

### En camino para el MVP (antes del 31 de diciembre de 2026)

| Fase | Entregable clave | Estado |
|---|---|---|
| **0.4-B** | Endurecimiento de fronteras (0.4-B1), lecturas y auditoría (0.4-B2), timeouts y estabilidad (0.4-B3), remediación post-revisión (0.4-B4 a 0.4-B6) | Completada |
| **0.5-A** | Contexto compartido versionado y compatibilidad Windows | Implementada |
| **0.5-A-R** | Integridad del historial, permisos y compromiso de estado y evento | GO independiente |
| **0.5-B** | Telemetría verificable, consumo y eficiencia | Aprobada |
| **0.5-C / 0.5-C-R** | Detección consultiva de trabajo redundante y cierre de `#stillValid` | Completada y aprobada |
| **0.6-A / 0.6-B** | Arquitectura ACP, `AcpProvider` mínimo (`agy acp`), procedencia confiable y smoke CLI aislado en WSL2 | Completada |
| **0.6-C** | Adaptador `CodexProvider` (`codex app-server`) y contratos de intervención humana | Planificada |
| **0.7 (`0.7.2`)** | Control Center local sobre `TaskEngine`, puente restringido Windows-a-WSL2 verificado offline | Implementada offline (`0.7.2`; smoke supervisado opt-in pendiente) |
| **0.8.0 – 0.9.3** | **Edición Web Pública Funcional** con núcleo real, proveedor simulado, persistencia/portabilidad, grafo extensible jerárquico con resaltado semántico (`0.9.1`), espacio de trabajo acoplable y redimensionable (`0.9.2`) y demostración interactiva guiada de valor y eficiencia con protección de datos del usuario (`0.9.3`) | **Implementada** (pendientes validación con personas, licencia y publicación autorizada en Pages) |
| **0.8+ (opcional)** | Acceso remoto seguro y recuperación con **UAO Remote Control** | Pospuesto tras MVP web público |
| **0.9** | Estabilización y preparación del lanzamiento | Planificada |
| **0.9.1** | Posible adelanto de UAO Skill Manager si sobra margen y el MVP ya es funcional, estable y completo en lo esencial | Opcional, sin retrasar la publicación |
| **1.0-MVP** | Publicación open source para Hack Club Clanker | Planificada |

Las [comunicaciones fiables](docs/ARCHITECTURE.md#comunicaciones-fiables) son requisitos futuros para 0.6–0.8. El núcleo actual solo conserva estado durante la vida del proceso. La demo pública permanece separada de cualquier instalación privada.

### Post-MVP (fuera del alcance del 31/12/2026)

**UAO Skill Manager (1.1 por defecto)** permitirá elegir skills por perfil y proveedor a partir de un catálogo del repositorio. Se estudiará una CLI de instalación voluntaria con versiones, licencias y procedencia verificables. Solo se adelantaría a 0.9.1 bajo las condiciones de la hoja de ruta.

Persistencia general en disco/SQLite, servidor MCP, scheduler concurrente avanzado, orquestador automático adaptativo y proveedores adicionales (activación de OpenCode como adaptador, FreeLLMAPI y APIs oficiales de terceros). El detalle completo está en [`docs/ROADMAP.md`](docs/ROADMAP.md).

---

## Ejemplo rápido (código funcional actual)

El núcleo actual permite registrar proveedores y agentes, definir políticas explícitas y ejecutar tareas de forma determinista sin red ni claves:

```ts
import { MockProvider, PermissionEngine, TaskEngine } from "universal-agent-orchestrator";

const permissions = new PermissionEngine({
  policies: [
    {
      id: "host-setup",
      effect: "allow",
      subjects: ["system:host"],
      actions: ["provider.register", "agent.register", "task.*"],
      resources: ["*"],
    },
    {
      id: "protect-critical-cancel",
      effect: "deny",
      subjects: ["agent:worker-1"],
      actions: ["task.cancel"],
      resources: ["task:critical-*"],
    },
  ],
});

const engine = new TaskEngine({ permissions });
const host = { id: "system:host", kind: "system" } as const;

engine.registerProvider(host, new MockProvider({
  defaultResponse: { kind: "success", output: "ok" },
}));

engine.registerAgent(host, {
  id: "worker-1",
  name: "Worker local",
  providerId: "mock",
  role: "worker",
  tier: "free",
  enabled: true,
});

const task = engine.createTask(host, { description: "Revisar contratos" });
engine.queueTask(host, task.id, "worker-1");
const result = await engine.startTask(host, task.id);
```

- El `Subject` procede siempre de una frontera de confianza, nunca del texto o metadatos de una tarea.
- No existe ningún administrador implícito: cualquier sujeto necesita una política que lo autorice.

---

## Puesta en marcha

Requisitos: **Node.js >= 22.0.0** y **npm >= 10** en Windows, Linux o macOS.

```bash
npm ci                                        # instalación reproducible
npm run build                                 # compila src/ a dist/
npm run typecheck                             # verificación estricta de tipos en src/ y tests/
npm test                                      # compila pruebas a dist-test/ y ejecuta node --test
npm run control-center                        # inicia el Control Center local en loopback (modo LOCAL; LIVE deshabilitado por defecto)
node dashboard/scripts/build-demo.mjs         # genera dashboard/src/uao-browser-core.js y demo/ de forma determinista (LF)
node --test dashboard/tests/dashboard.test.js # ejecuta la suite del dashboard y la edición web pública (66 pruebas)
node dashboard/tests/browser-integrity.mjs chromium # o ruta al ejecutable de Chrome, sin instalar dependencias
```

Para previsualizar la edición web pública estática localmente (compatible con el subdirectorio `/universal-agent-orchestrator/` de GitHub Pages):

```bash
npm run build
node dashboard/scripts/build-demo.mjs
python -m http.server 8080 --bind 127.0.0.1 --directory demo   # abrir http://127.0.0.1:8080/
```

También puede abrirse directamente `demo/index.html` en un navegador moderno (`file://`) sin instalar Node.js ni iniciar servidor.

**Graph** y el espacio acoplable (`0.9.2`) mantienen el lienzo extensible en el centro. Arrastra pestañas o cabeceras para mover **Tasks**, **Agents**, **Shared context**, **Permissions**, **Efficiency**, **Inspector**, **Activity** o **Run summary** entre las zonas **Left**, **Right** y **Bottom**, agruparlos en pestañas o dividirlos en paralelo (apilados en los laterales o lado a lado abajo), o usa el menú `⋯` de cada panel como alternativa accesible sin arrastre. Los divisores admiten arrastre, teclado y doble clic para restablecer el tamaño. Las preferencias de disposición se guardan aparte (`uao.public.workspace.layout.v1`) sin alterar el documento `uao-workspace.json`, y **Reset layout** recupera la distribución inicial conservando agentes, tareas, contexto, permisos y posiciones del grafo.

**View result** muestra la salida simulada. **Copy result** la copia bajo petición o permite seleccionarla manualmente si falla el portapapeles. Las tareas y sus resultados duran la sesión actual.

En **Guide**, selecciona cualquier paso, incluso si ya está completo. **Show me where** abre el panel y resalta el control sin activarlo. Desde cero, añade dos agentes para editar una conexión entre ellos.

Para probar la propuesta de valor sin configurar nada, abre **Guide → Interactive value demo**: recorre en 5 pasos reales sobre el núcleo en navegador (1) contexto compartido `v1` + tarea de solo lectura con resultado simulado y copia al portapapeles, (2) actualización a `v2` con aviso `Outdated context`, (3) una operación permitida y dos denegadas evaluadas por `PermissionEngine` con auditoría HMAC-SHA256, (4) detección consultiva de redundancia (`Reuse recommended`, `applied: 0`, sin omisión automática) y (5) frontera honesta de medición (duraciones reales de reloj del navegador y contadores internos; salida del proveedor simulada; tokens reales, coste, cuota, actividad humana y ahorro medido explícitamente en `Unknown`). Si ya tienes datos en tu espacio de trabajo, aparece una confirmación explícita con opción de exportar antes de reemplazar, y **Replay demo** reinicia la demostración sin alterar tu disposición personalizada de paneles acoplables.

Para completar **Share context, then duplicate**, rellena **Title** y **Content** en **Shared context**, pulsa **Add context** y después **Use in task**. En **Tasks**, comprueba **Shared context (optional)**, escribe una descripción y ejecuta una consulta de solo lectura con **Run task**. Cuando termine correctamente, pulsa **Duplicate** en esa misma fila. Consulta **Efficiency → Redundancy recommendations**. La copia conserva la versión adjunta y queda en cola. El paso exige que la recomendación vigente identifique como reutilizable el resultado de esa misma tarea. Un posible duplicado no basta. El contexto por sí solo no determina si se puede reutilizar un resultado.

Para compilar en modo watch durante el desarrollo:

```bash
npm run dev
```

---

## Estructura del repositorio

```text
universal-agent-orchestrator/
├── src/
│   ├── contracts/      # Tipos puros (Task, Agent, Provider, Event, Permission, Context, Telemetry)
│   ├── core/           # TaskEngine, PermissionEngine, adaptadores platform/platform.browser, contexto, telemetría, eficiencia y auditoría
│   ├── browser/        # BrowserSimulatedProvider y BrowserWorkspaceEngine (runtime en navegador sin Node.js)
│   ├── adapters/       # MockProvider offline
│   ├── providers/      # Adaptadores reales acotados (acp/ y puente aislado wsl/, nunca empaquetados en demo/)
│   ├── control-center/ # Servidor HTTP loopback conectado a TaskEngine (modo LOCAL y frontera LIVE)
│   └── index.ts        # Punto de entrada público
├── scripts/            # Arranque local del Control Center y smoke script opt-in de Antigravity ACP
├── tests/              # Pruebas del núcleo, edición web, ACP, puente WSL y Control Center con node:test
├── dashboard/          # Frontend oficial reutilizable (Edición Web Pública, simulación y modo LOCAL, 70 pruebas)
├── demo/               # Edición web pública estática autónoma generada en LF (file:// y GitHub Pages)
├── tools/
│   └── dev-runner/  # Herramienta interna temporalmente aparcada (fuera del núcleo)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DASHBOARD.md
│   ├── ROADMAP.md
│   └── DECISIONS.md
├── .gitattributes   # Política LF explícita para dashboard/ y demo/
├── AGENTS.md        # Reglas canónicas y metodología permanente
└── package.json
```

---

## Documentación

- [`README.md`](README.md): documentación principal en inglés.
- [`docs/ROADMAP.md`](docs/ROADMAP.md): hoja de ruta completa, separación MVP vs. Post-MVP y criterios de salida.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): arquitectura actual, contratos y diseño previsto.
- [`docs/DASHBOARD.md`](docs/DASHBOARD.md): documentación del dashboard y de la edición web pública.
- [`docs/DECISIONS.md`](docs/DECISIONS.md): registro de decisiones técnicas (ADR-001 a ADR-048).
- [`docs/BACKLOG.md`](docs/BACKLOG.md): ideas futuras sin compromiso de MVP.
- [`AGENTS.md`](AGENTS.md): reglas de alcance, seguridad y metodología permanente.

## Licencia

Pendiente de decisión antes del lanzamiento open source del MVP (ver ADR-007 en [`docs/DECISIONS.md`](docs/DECISIONS.md)). El paquete permanece marcado como `private` y `UNLICENSED` hasta que se acuerde la licencia definitiva.
