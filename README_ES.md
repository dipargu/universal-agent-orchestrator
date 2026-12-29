<div align="center">

<img src="docs/assets/uao-banner.svg" alt="Universal Agent Orchestrator — Orquestación multiagente agnóstica de proveedor" width="920" />

<p>
  <a href="./README.md">English</a> · <strong>Español</strong>
</p>

<p>
  <a href="#puesta-en-marcha">Puesta en marcha</a> •
  <a href="#capacidades-principales">Capacidades</a> •
  <a href="#demostración-interactiva-de-valor">Demo de valor</a> •
  <a href="#edición-web-pública-vs-control-center-local">Web vs. Local</a> •
  <a href="#integraciones-de-proveedores-y-fronteras-honestas">Proveedores y límites</a> •
  <a href="#limitaciones-actuales">Limitaciones</a> •
  <a href="#documentación">Documentación</a>
</p>

</div>

---

## Qué es UAO

**Universal Agent Orchestrator (UAO)** es una capa de orquestación open source y agnóstica de proveedor para agentes de programación con IA. Su objetivo es **maximizar la calidad de desarrollo por token consumido**, en lugar de lanzar enjambres de agentes en paralelo sin control.

UAO ofrece un único núcleo en TypeScript estricto con **cero dependencias de runtime** que se ejecuta en dos entornos estrictamente separados:

- **Edición Web Pública (`demo/`):** Ejecuta el núcleo real de UAO en memoria (`TaskEngine`, `PermissionEngine`, `SharedContextStore`, `EfficiencyEngine`, `TelemetryLog` y `PermissionAuditLog` con HMAC-SHA256) directamente en el navegador junto a un simulador determinista sin red (`BrowserSimulatedProvider`), sin backend, cuentas ni claves API.
- **Control Center local (`src/control-center/`):** Servidor Node.js vinculado únicamente a loopback (`127.0.0.1` / `::1`) que expone el núcleo real con autenticación Bearer + CSRF generada por el host y fronteras experimentales estrictamente opt-in para proveedores reales.

> **Estado pre-lanzamiento (`0.9.4`):** Hito de preparación de lanzamiento previo a UAO `1.0.0` (meta: MVP open source con Edición Web Pública para Hack Club Clanker). La elección de licencia open source ([`ADR-007`](docs/DECISIONS.md#adr-007)) y la publicación en GitHub Pages siguen pendientes de confirmación expresa del propietario.

---

## El problema y el valor práctico

Ejecutar varios agentes de programación sin orquestación suele multiplicar las lecturas duplicadas del mismo repositorio, generar decisiones sobre especificaciones obsoletas, difuminar permisos y producir cifras de ahorro imposibles de verificar.

UAO ataca ese problema con cuatro mecanismos concretos:

1. **Un ejecutor por defecto; delegación estructurada cuando aporta valor.** Las tareas siguen una máquina de estados explícita (`pending → queued → running → succeeded | failed | cancelled`) con ejecución de una tarea a la vez, timeouts configurables y cancelación cooperativa (`AbortSignal`).
2. **Permisos deterministas sin LLM en el bucle de seguridad.** Toda mutación, lectura, suscripción a eventos, consulta de auditoría y ruta dirigida entre agentes se evalúa síncronamente en `PermissionEngine` (**denegación por defecto**, precedencia de `deny` sobre `allow`, frontera de confianza validada para `Subject` y auditoría acotada con referencias opacas HMAC-SHA256 por instancia).
3. **Contexto compartido versionado con detección de obsolescencia.** Los agentes publican y actualizan contexto por ámbito (`v1 → v2`) con control optimista (`expectedVersion`) e invalidación explícita. Las tareas vinculadas a versiones anteriores muestran el aviso `Outdated context` (`stale`) sin alterar el historial.
4. **Detección consultiva de redundancia sin ahorros inventados.** `EfficiencyEngine` compara equivalencia declarada, clasificación de efectos (`pure_query` frente a operaciones mutantes) y referencias de contexto para recomendar la reutilización de un resultado previo verificado. Las recomendaciones son estrictamente consultivas (`applied: 0`): UAO nunca omite tareas automáticamente ni inventa ahorros de tokens o dinero.

---

## Capacidades principales

<div align="center">
  <img src="docs/assets/screenshot-workspace-graph.png" alt="Espacio de trabajo de grafo en la Edición Web Pública de UAO con resaltado semántico e inspector" width="960" />
  <br />
  <sub><em>Edición Web Pública — Grafo de comunicación extensible con resaltado semántico de rutas (entrante, saliente, bidireccional), paneles acoplables e inspector de agente.</em></sub>
</div>

### Jerarquía de grafo configurable y conexiones dirigidas

- **Lienzo extensible en coordenadas de mundo:** Arrastra agentes libremente por el espacio validado (`[-50000, 50000]`), desplaza el fondo, haz zoom anclado al puntero y usa `Fit`, `100%` y navegación por teclado sin encogimiento inverso de nodos.
- **Jerarquía configurable (`L → R` / `T → B`):** Alterna entre disposición de izquierda a derecha y de arriba a abajo conservando posiciones manuales independientes por orientación y reorganización explícita (`Auto-arrange`). La jerarquía visual permanece desacoplada de los permisos de ejecución.
- **Permisos dirigidos de comunicación:** Cada ruta `A → B` es independiente de `B → A` y se evalúa con `PermissionEngine`. Al pasar el puntero, enfocar o seleccionar un agente se resaltan sus canales reales entrantes (azul), salientes (verde) y bidireccionales (morado). Una ruta permitida nunca concede acceso a archivos, herramientas ni modificación de políticas.

### Paneles acoplables y redimensionables

- **Tres zonas acoplables (`Left`, `Right`, `Bottom`)** alrededor del grafo central alojan 8 paneles persistentes: **Tasks**, **Agents**, **Shared context**, **Permissions**, **Efficiency**, **Inspector**, **Activity** y **Run summary**.
- Arrastra pestañas o cabeceras para mover paneles, agruparlos en pestañas o dividir zonas en paralelo (o utiliza el menú accesible `⋯` de cada grupo sin arrastre).
- Ajusta divisores con puntero o teclado (`role="separator"`); la disposición se guarda localmente en `uao.public.workspace.layout.v1` separada de los archivos portables `uao-workspace.json`, y **Reset layout** recupera la distribución inicial sin tocar los datos del espacio.

### Permisos, auditoría, contexto compartido y control de redundancia

<div align="center">
  <img src="docs/assets/screenshot-permissions-efficiency.png" alt="Recomendaciones de eficiencia, métricas honestas y permisos dirigidos de agentes en UAO" width="960" />
  <br />
  <sub><em>Recomendaciones consultivas de eficiencia (0 aplicadas automáticamente), métricas honestas (tokens, coste, cuota y ahorro explícitamente en Unknown) y permisos dirigidos.</em></sub>
</div>

- **Permisos y auditoría:** Edita rutas dirigidas en el Inspector o en la matriz **Permissions**. En el núcleo, cada decisión `allow`/`deny` se registra en un búfer FIFO acotado (`PermissionAuditLog`) sustituyendo identificadores sensibles por referencias opacas HMAC-SHA256 únicas por instancia.
- **Contexto compartido versionado:** Publica, actualiza (`v1 → v2`) e invalida entradas de contexto en el ámbito `workspace`, con políticas de solo lectura por agente (por ejemplo, `Bug reviewer` puede leer contexto pero `PermissionEngine` le deniega escrituras). Los patrones conocidos de secretos se rechazan antes de guardarse.
- **Detección consultiva de redundancia:** Las tareas duplicadas de solo lectura (`pure_query`) con equivalencia exacta declarada y referencias de contexto válidas muestran la recomendación **Reuse recommended**. Se distingue explícitamente la reutilización sobre contexto histórico sustituido frente al contexto vigente, se rechaza la reutilización entre versiones distintas y la invalidación caduca las recomendaciones afectadas.

---

## Demostración interactiva de valor

<div align="center">
  <img src="docs/assets/screenshot-value-demo.png" alt="Demostración interactiva de valor de 5 etapas de UAO mostrando contexto obsoleto, recomendación de reutilización y registro de actividad" width="960" />
  <br />
  <sub><em>Demostración interactiva de 5 etapas ejecutando operaciones reales en el núcleo de navegador: contexto v1→v2, obsolescencia, decisiones allow/deny, recomendación de reutilización y métricas honestas.</em></sub>
</div>

Abre **Guide → Interactive value demo** en la Edición Web Pública para recorrer de forma guiada y repetible 5 operaciones reales sobre el motor en el navegador:

1. **Shared context & task:** Publica `ui-spec` (`v1`) y ejecuta una tarea de solo lectura vinculada a esa versión; inspecciona y copia su salida simulada.
2. **Version & staleness:** Publica `api-contract` (`v1`), actualiza `ui-spec` a `v2` y ejecuta una tarea posterior sobre `v2` mientras la Tarea 1 queda marcada como **Outdated context** (`stale`).
3. **Allow vs. deny:** Ejecuta 1 ruta permitida y 2 acciones denegadas (una ruta no autorizada y una escritura de contexto por un agente de solo lectura), registradas síncronamente con referencias opacas HMAC-SHA256.
4. **Reuse recommendation:** Encola un duplicado equivalente de solo lectura de la Tarea 2 sobre el contexto vigente para observar una recomendación consultiva **Reuse recommended** (`applied: 0`); tú decides cancelarla o ejecutarla.
5. **Honest metrics:** Revisa duraciones medidas con el reloj del navegador, contadores de ejecución y por qué la salida simulada y los tokens, coste, cuota y ahorro no medidos permanecen explícitamente en `Unknown`.

Si tu espacio ya contiene datos propios, una confirmación en línea ofrece **Export workspace first** antes de cargar la demo, y **Replay demo** reinicia limpiamente sin alterar tu disposición personalizada de paneles acoplables.

---

## Puesta en marcha

### Opción 1 — Edición Web Pública (sin instalación)

- Abre `demo/index.html` directamente en un navegador moderno (`file://`), o sirve `demo/` mediante un servidor HTTP local.
- URL prevista en GitHub Pages (pendiente de publicación autorizada): `https://dipargu.github.io/universal-agent-orchestrator/`

### Opción 2 — Compilar, probar y ejecutar localmente

**Requisitos:** Node.js `>= 22.0.0` y npm `>= 10.0.0` (Windows, Linux o macOS).

```bash
git clone https://github.com/dipargu/universal-agent-orchestrator.git
cd universal-agent-orchestrator

npm ci                                              # Instalación reproducible (solo devDependencies)
npm run build                                       # Compila el núcleo TypeScript (src/ -> dist/)
npm run typecheck                                   # Verificación estricta de tipos en src/ y tests/
npm test                                            # Ejecuta suites del núcleo, edición web, ACP, WSL y Control Center
node dashboard/scripts/build-demo.mjs               # Genera de forma determinista la Edición Web Pública (demo/)
node --test dashboard/tests/dashboard.test.js       # Ejecuta las pruebas del dashboard y la Edición Web Pública
```

Para previsualizar localmente la Edición Web Pública estática (compatible con las rutas relativas de GitHub Pages):

```bash
python -m http.server 8080 --bind 127.0.0.1 --directory demo
# Abrir http://127.0.0.1:8080/
```

Para iniciar el Control Center local (servidor Node.js en loopback respaldado por `TaskEngine` + `MockProvider`; proveedores reales deshabilitados por defecto):

```bash
npm run build
npm run control-center
# Abre http://127.0.0.1:4173/ (autenticación Bearer + CSRF generada por el host; sin exposición externa)
```

<details>
<summary><strong>Ejemplo programático mínimo del núcleo (TypeScript offline)</strong></summary>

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
      id: "deny-critical-cancel",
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

- Todo `Subject` debe proceder de una frontera de confianza del host, nunca del texto ni de los metadatos de una tarea.
- No existe ningún administrador implícito: toda acción requiere una política `allow` explícita.

</details>

---

## Edición Web Pública vs. Control Center local

UAO ejecuta el mismo núcleo en dos entornos estrictamente separados:

| Capacidad | Edición Web Pública (`demo/`, navegador) | Control Center local (`src/control-center/`, Node.js) |
|---|---|---|
| Núcleo (`TaskEngine`, `PermissionEngine`, `SharedContextStore`, `EfficiencyEngine`) | Real (empaquetado en navegador vía `platform.browser.ts`) | Real (proceso local Node.js vía `platform.ts`) |
| Auditoría (`PermissionAuditLog`) | Real (Web Crypto CSPRNG + RFC 2104 HMAC-SHA256) | Real (`node:crypto` CSPRNG + HMAC-SHA256) |
| Ejecución / inferencia de tareas | **Simulación determinista sin red** (`BrowserSimulatedProvider`) | `MockProvider` local por defecto + frontera experimental opt-in WSL2/ACP |
| Telemetría de duración | Real del navegador (`performance.now()`) | Real del proceso (`node:perf_hooks`) |
| Tokens, coste, cuota, actividad humana y ahorro | Explícitamente `Unknown` (sin invención) | Explícitamente `Unknown` salvo fuente verificable |
| Edición de políticas y espacio de trabajo | Interactiva en navegador; guardado local (`localStorage`) y exportación/importación JSON sin cifrar | `PermissionEngine` propiedad exclusiva del backend; edición desde UI deshabilitada |
| Semántica de seguridad | **Modelo de políticas de sesión a nivel de aplicación** (NO es frontera de seguridad frente a quien controla su navegador) | **Frontera local en loopback** (`127.0.0.1` / `::1`, Bearer + CSRF, validación Host/Origin/Sec-Fetch-Site, lista blanca estricta de estáticos) |
| Archivos del host, subprocesos y credenciales | Ninguno (solo archivos JSON de espacio elegidos por el usuario) | Controlados por el host de confianza; nunca empaquetados en `demo/` |

> **Aviso de privacidad del espacio web:** El guardado en el navegador (`localStorage`) y los archivos exportados `uao-workspace.json` **no están cifrados** e incluyen todas las versiones de texto del contexto compartido (incluso las invalidadas). **Nunca introduzcas secretos, tokens ni credenciales privadas** en la Edición Web Pública.

---

## Integraciones de proveedores y fronteras honestas

### Qué es real y qué es simulado

- **Real en ambos entornos:** Máquina de estados de tareas, ejecución única por turno (`single-flight`), timeouts, cancelación cooperativa (`AbortSignal`), `PermissionEngine` deny-by-default, `PermissionAuditLog` con referencias opacas HMAC-SHA256, `SharedContextStore` versionado con detección de obsolescencia y rechazo de secretos, `EfficiencyEngine` consultivo y telemetría monotónica de duración.
- **Simulado por defecto:** `BrowserSimulatedProvider` (Edición Web Pública) y `MockProvider` (Control Center local / pruebas) generan salidas deterministas sin red y quedan etiquetados como `simulated: true` en telemetría.
- **Explícitamente `Unknown`:** Consumo real de tokens (salvo fuente verificable del proveedor), coste monetario, cuotas del proveedor, actividad humana efectiva y ahorro medido de tokens (`EfficiencySummary.savings === "unknown"`).

### Integraciones actuales de proveedores (experimentales)

- **`MockProvider` (`src/adapters/mock-provider.ts`):** Proveedor determinista offline para desarrollo y pruebas (sin red, reloj inyectable, latencia, cancelación y respuestas tardías).
- **`AcpProvider` (`src/providers/acp/`):** Adaptador mínimo ACP v1 sobre `stdio` JSON-RPC con `shell: false`, entorno heredado acotado, denegación `fail-closed` de todas las solicitudes de permisos/herramientas (`session/request_permission`) y confirmación real de salida del hijo directo. Verificado offline con doble de subproceso y mediante un smoke test controlado de solo texto (`agy acp`) bajo el usuario aislado de WSL2 `uaosmoke`.
- **`AntigravityWslSmokeProvider` (`src/providers/wsl/`):** Puente restringido y opt-in de Windows a WSL2 (`UAO_ENABLE_LIVE_WSL_SMOKE=1` + confirmación de un solo uso por ejecución) limitado a un único prompt fijo de solo texto dentro de WSL2 aislado (`uaosmoke`, sin unidades Windows montadas y con `WSLInterop` deshabilitado). La ejecución nativa en Windows permanece bloqueada incondicionalmente por aislamiento insuficiente de subprocesos.
- **Planificado (aún no implementado):** `CodexProvider` (`codex app-server`), bandeja local de aprobación humana y adaptadores adicionales (ver [`docs/ROADMAP.md`](docs/ROADMAP.md)).

---

## Limitaciones actuales

- **Sin inferencia LLM real en la Edición Web Pública:** Las salidas en navegador son deterministas y simuladas localmente; no se realizan peticiones de red externas.
- **Sin ahorro medido de tokens ni dinero todavía:** La detección de redundancia es estrictamente consultiva (`applied: 0`), nunca omite tareas de forma automática y mantiene `savings` en `unknown` hasta integrar proveedores reales con telemetría verificable.
- **Los permisos en cliente no son un sandbox del navegador:** En la Edición Web Pública, `PermissionEngine` modela fielmente las políticas de sesión, pero quien controla o modifica su propio navegador controla la ejecución del cliente.
- **Sin persistencia de backend en el núcleo:** `TaskEngine` mantiene el estado solo en memoria durante el proceso o la sesión. La persistencia web (`localStorage` + `uao-workspace.json`) guarda únicamente configuración del espacio y versiones de texto del contexto; tareas, resultados, auditoría y métricas duran solo la sesión.
- **Alcance experimental de proveedores reales:** La ejecución real con herramientas habilitadas y la ejecución nativa en Windows permanecen bloqueadas. `AcpProvider` y el puente WSL2 se limitan a verificación aislada de solo texto.
- **Detección de `Proxy` en navegador:** `platformIsProxy` devuelve `false` en navegadores (ECMAScript no ofrece una primitiva nativa equivalente a `node:util/types.isProxy`, que sí permanece activa en Node.js); las demás validaciones estructurales de inmutabilidad siguen activas en ambos entornos.
- **Pendientes antes de `1.0.0`:** Validación independiente con personas, elección definitiva de licencia open source ([`ADR-007`](docs/DECISIONS.md#adr-007)), alineación de metadatos de publicación en `package.json` y habilitación autorizada de GitHub Pages.

---

## Estructura del repositorio

```text
universal-agent-orchestrator/
├── src/
│   ├── contracts/       # Tipos puros TypeScript (Task, Agent, Provider, Event, Permission, Context, Telemetry, Efficiency)
│   ├── core/            # TaskEngine, PermissionEngine, SharedContextStore, telemetría, eficiencia, auditoría y adaptadores de plataforma
│   ├── browser/         # BrowserSimulatedProvider y BrowserWorkspaceEngine (cero dependencias de Node.js)
│   ├── adapters/        # MockProvider offline
│   ├── providers/       # Adaptadores experimentales del host (acp/ y puente aislado wsl/ — excluidos de demo/)
│   ├── control-center/  # Servidor HTTP local en loopback sobre TaskEngine
│   └── index.ts         # Punto de entrada público
├── dashboard/           # Fuente del frontend reutilizable, empaquetador determinista de demo y suites de pruebas
├── demo/                # Edición Web Pública estática generada (LF, rutas relativas ./)
├── scripts/             # Lanzador del Control Center local y script opt-in de smoke ACP
├── tests/               # Pruebas del núcleo, edición web, ACP, puente WSL y Control Center (node:test)
├── docs/                # Arquitectura, especificación del dashboard, ADRs, hoja de ruta, guía de publicación y recursos visuales
├── SECURITY.md          # Modelo de seguridad, fronteras de confianza y reporte de vulnerabilidades
├── CHANGELOG.md         # Historial de versiones
└── AGENTS.md            # Reglas canónicas de alcance y metodología del repositorio
```

---

## Documentación

- [`README.md`](README.md) — Main documentation in English.
- [`SECURITY.md`](SECURITY.md) — Modelo de seguridad, fronteras de confianza, límites conocidos y divulgación responsable.
- [`CHANGELOG.md`](CHANGELOG.md) — Historial completo previo al lanzamiento.
- [`docs/RELEASE_NOTES_0.9.4.md`](docs/RELEASE_NOTES_0.9.4.md) — Notas de preparación del hito `0.9.4`.
- [`docs/PUBLISHING.md`](docs/PUBLISHING.md) — Verificación estática para GitHub Pages y lista de publicación.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Arquitectura, contratos, invariantes del núcleo y formato `uao-workspace` v1.
- [`docs/DASHBOARD.md`](docs/DASHBOARD.md) — Especificación visual y funcional del dashboard.
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Registro de decisiones arquitectónicas (`ADR-001` a `ADR-049`).
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — Hoja de ruta, alcance MVP y elementos Post-MVP.

---

## Licencia

La elección de licencia open source está pendiente de confirmación del propietario antes del lanzamiento público `1.0.0` (ver [`ADR-007`](docs/DECISIONS.md#adr-007)). Hasta que se formalice, el paquete permanece marcado como `private` y `UNLICENSED`.
