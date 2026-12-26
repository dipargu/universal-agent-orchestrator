# UAO — Especificación Visual y Funcional del Dashboard Oficial

Documento canónico de diseño, interacción y arquitectura del frontend oficial de **Universal Agent Orchestrator (UAO)** y su demostración pública independiente.

> **Estado actual (`0.8.6`):** El frontend oficial opera en **tres modos estrictamente separados**: (1) **Edición Web Pública Funcional (`demo/` y `dashboard/index.html`)**, rediseñada en `0.8.5` para mostrar el grafo de comunicación como protagonista inmediato en escritorio con panel lateral de guía, banco de trabajo e inspector, persistencia/portabilidad local (`0.8.4`) y verificación A–L en Chromium bajo `/universal-agent-orchestrator/`, ejecutando el núcleo real de UAO en navegador (`TaskEngine`, `PermissionEngine`, `SharedContextStore`, `TelemetryLog`, `EfficiencyEngine` y `PermissionAuditLog`) con proveedor determinista simulado (`BrowserSimulatedProvider`) a través de `BrowserWorkbenchApp`; (2) **Control Center local (`LOCAL`)** servido por `src/control-center/` sobre loopback (`local-main.js` + `CoreDataSource`); y (3) la clase histórica `SimulatedDataSource`/`DashboardController`, conservada para regresiones de visualización y animación.

---

## 1. Identidad visual y dirección de diseño

La interfaz sigue una estética de herramienta de ingeniería: observabilidad técnica, topología de red dirigida, densidad controlada y claridad operativa.

Principios obligatorios para cualquier evolución futura:

- **Sin estética comercial ni decorativa:** prohibidos degradados morados/azules, brillos (`glow`), `glassmorphism`, neones, sombras coloreadas, emojis decorativos, insignias innecesarias e ilustraciones genéricas de IA.
- **El mapa de comunicación es el protagonista visual.**
- **Semántica real:** los colores comunican estados y categorías reales, nunca ornamentación.
- **Sin recursos externos:** tipografía del sistema (`system-ui` y `ui-monospace`/`Consolas`), iconos SVG lineales propios y cero dependencias de CDN o fuentes externas.
- **Referencia de calidad:** orientada a precisión y sobriedad editorial (inspiración conceptual en principios de claridad de interfaces técnicas como *Unslop*, sin copiar código ni incluir referencias externas en la interfaz).

---

## 2. Paleta cromática oficial

| Token CSS | Valor | Uso |
|---|---|---|
| `--bg` | `#141516` | Fondo principal de la aplicación |
| `--panel` | `#1a1b1d` | Superficie de paneles |
| `--raised` | `#222426` | Controles elevados, botones secundarios y filas seleccionadas |
| `--graph-bg` | `#171819` | Lienzo del mapa SVG (con trama de puntos `#303234`) |
| `--line` | `#303235` | Bordes estructurales finos (`1px`) |
| `--text` | `#e9e9e6` | Texto principal |
| `--secondary` | `#b1b4b6` | Texto secundario, descripciones y etiquetas |
| `--muted` | `#8b9094` | Metadatos, estados inactivos y leyendas |
| `--accent` | `#b4cf91` | Acento principal de UAO (selección, rutas activas y reutilización) |
| `--good` | `#a1be91` | Estado completado y rutas permitidas |
| `--warn` | `#d0ad76` | Simulación local, estado `Reporting`/`Paused`, hallazgos QA y cambios pendientes |
| `--bad` | `#d18e86` | Mensajes denegados, fallos y estado `Blocked`/`Failed` |
| `--blue` | `#8eb3d4` | Estado `Working` y eventos de actualización de política |

Reglas geométricas:

- Radios moderados de `5px` a `8px`.
- Espaciado basado en múltiplos de `4px`.
- Transiciones discretas (`0.14s–0.20s`), desactivadas automáticamente bajo `prefers-reduced-motion: reduce`.

---

## 3. Distribución y adaptación responsiva

Estructura fija en todos los modos (demo simulada y futura aplicación conectada):

1. **Barra superior (`56px`):** logotipo jerárquico de UAO, nombre `UAO / Universal Agent Orchestrator`, identificador del workspace y píldora de modo de ejecución (`Local simulation` en modo demo; preparada para `Connected`, `Disconnected` y `Read-only`).
2. **Encabezado del workspace:** título `Agent network`, objetivo de la ejecución, identificador y estado (`Run 001 · Ready | Running | Paused | Complete`).
3. **Controles de ejecución:** selector compacto de velocidad (`0.5x`, `1x`, `2x`, `4x`), `Edit connections`, `Reset`, `Step` y botón primario `Start demo` / `Pause` / `Continue` / `Replay`.
4. **Área principal (`grid` escritorio: `minmax(0, 1fr) 300px`, separación `16px`):**
   - Izquierda: panel **Communication map** con pestañas `Graph` y `Permissions`, filtros `Active only` / `Recent`, zoom discreto (`−`, `100%`, `+`, `Layout`), lienzo SVG, leyenda y nota operativa.
   - Derecha: panel **Inspector** (`300px`) para agentes (con controles individuales `Pause agent`, `Resume agent`, `Stop agent` y tarjeta de resumen de continuidad), conexiones (con editor de permisos), creación de conexiones y detalle de eventos.
5. **Área inferior (`grid` escritorio: `minmax(0, 1fr) 300px`, separación `16px`):**
   - Izquierda: panel **Activity** con filtros (`All`, `Delivered`, `Denied`, `Reuse`, `Findings`, `Policy`, `Lifecycle`) y listado seleccionable.
   - Derecha: panel **Run summary** con etiqueta explícita `Simulated`, métricas (incluyendo mensajes pendientes, tareas bloqueadas y agentes pausados/detenidos) y barra de progreso.
6. **Pie técnico discreto:** estado del modo simulado y revisión de política activa (`Policy vN · X directed routes`).

Adaptación por resolución (rediseño `0.8.5`):

- **Escritorio (`>= 1100px`, verificado en `1440×900` y `1366×768`):** cabecera compacta (`48px`), mapa de comunicación principal fijo (`position: sticky`) a la izquierda visible de inmediato sin desplazamiento y carril derecho de `392px` con la guía, el banco de trabajo (`Tasks`, `Agents`, `Shared context`, `Efficiency`) y el `Inspector`; fila inferior de `Activity` y `Run summary`.
- **Tablet y pantallas medianas (`641px – 1099px`, verificado en `760×900`):** flujo vertical de una columna (encabezado → guía → mapa → banco de trabajo en 2 columnas → inspector → actividad → resumen) sin desbordamiento horizontal global.
- **Móvil (`<= 640px`, verificado en `390×844`):** controles táctiles ampliados (`min-height: 40px` en botones y campos de formulario), formularios en una columna, pestañas desplazables y mapa SVG con desplazamiento horizontal interno intencional.

---

## 4. Arquitectura de componentes del frontend

La interfaz se mantiene completamente separada de `src/` (núcleo) y de `tools/dev-runner/`.

```text
dashboard/                          # Fuente única de verdad del frontend reutilizable
├── index.html                      # Entrada modular ESM (servidores estáticos / desarrollo)
├── styles/dashboard.css            # Hoja de estilos oficial de UAO
├── types/index.d.ts                # Contratos TypeScript del frontend (alineados con src/contracts/)
├── scripts/build-demo.mjs          # Empaquetador determinista sin dependencias (dashboard/ -> demo/)
├── src/
│   ├── dom-utils.js                # Helpers seguros de DOM/SVG (solo textContent, sin innerHTML)
│   ├── model.js                    # Agentes iniciales, pares, rutas iniciales y persistencia validada
│   ├── policy-store.js             # Fuente única de verdad de permisos dirigidos y revisiones
│   ├── geometry.js                 # Rutas ortogonales canónicas/dinámicas, tangentes y carriles
│   ├── animator.js                 # Animador concurrente SVG rAF (punto + estela + flecha + lotes)
│   ├── data-source.js              # Contrato DashboardDataSource y SimulatedDataSource
│   ├── graph-view.js               # Renderizado incremental del mapa SVG, zoom, filtros y arrastre
│   ├── inspector-view.js           # Inspector de agentes, conexiones (+ editor), nuevas rutas y eventos
│   ├── matrix-view.js              # Matriz interactiva de permisos dirigidos
│   ├── activity-view.js            # Registro de actividad seguro con filtros y selección
│   ├── summary-view.js             # Resumen de ejecución y distinción simulado vs. desconocido
│   ├── controller.js               # Coordinador de vistas, ciclo de vida y almacenamiento local
│   └── main.js                     # Arranque del navegador con SimulatedDataSource
└── tests/
    ├── dom-harness.js              # Entorno determinista ligero de DOM/SVG/reloj/rAF para node:test
    └── dashboard.test.js           # Suite funcional (30+ comprobaciones con node:test)

demo/                               # Demostración pública autónoma (file:// y GitHub Pages)
├── index.html                      # Entrada HTML pública con rutas relativas ./
├── dashboard.css                   # Copia sincronizada de dashboard/styles/dashboard.css
└── demo-bundle.js                  # Bundle IIFE determinista generado desde dashboard/src/
```

---

## 5. Topología inicial y posicionamiento

El lienzo SVG usa `viewBox="0 0 1000 550"`. El **Orchestrator** ocupa siempre la posición superior central y los cuatro subagentes se distribuyen debajo:

| Agente | Rol | Modelo (demo) | Coordenadas (`x, y, w, h`) |
|---|---|---|---|
| **Orchestrator** | Main agent · routing & policy | `Mock / coordinator` | `390, 32, 220, 88` |
| **Designer** | UI specification | `Mock / design` | `72, 230, 208, 88` |
| **Frontend** | Interface implementation | `Mock / frontend` | `396, 230, 208, 88` |
| **Backend** | API implementation | `Mock / backend` | `720, 230, 208, 88` |
| **Bug reviewer** | QA · findings broadcast | `Mock / QA` | `396, 430, 208, 88` |

Topología inicial exacta (**5 nodos, 9 conexiones visibles, 16 rutas dirigidas autorizadas**):

- **Canales obligatorios del orquestador (línea continua, bidireccionales):**
  - `Orchestrator ↔ Designer` (`od`)
  - `Orchestrator ↔ Frontend` (`of`)
  - `Orchestrator ↔ Backend` (`ob`)
  - `Orchestrator ↔ Bug reviewer` (`or`)
- **Canales entre subagentes (línea discontinua):**
  - `Designer → Frontend` (`df`, etiqueta `UI spec`, unidireccional)
  - `Backend → Frontend` (`bf`, etiqueta `API contract`, unidireccional)
  - `Bug reviewer ↔ Designer` (`rd`, bidireccional)
  - `Bug reviewer ↔ Frontend` (`rf`, bidireccional)
  - `Bug reviewer ↔ Backend` (`rb`, bidireccional)
- **Rutas denegadas inicialmente (4):** `Frontend → Designer`, `Frontend → Backend`, `Designer → Backend` y `Backend → Designer`.

Si el usuario crea una conexión directa entre `Designer` y `Backend` (`db`), el enrutamiento la traza por el pasillo superior libre (`y = 196`) sin atravesar el interior del nodo `Frontend`.

---

## 6. Modelo dirigido de comunicación y separación de permisos

- `PolicyStore` es la **única fuente de verdad** para grafo, flechas, matriz, inspector y comprobación de envíos en la simulación.
- Cada ruta es **dirigida e independiente**: modificar `A → B` no altera `B → A`.
- Las 4 conexiones bidireccionales del `Orchestrator` están marcadas como **obligatorias** (`required: true`) y no pueden deshabilitarse accidentalmente en esta topología.
- **Permisos estrictamente separados:** una ruta de comunicación autorizada nunca concede autoridad para asignar tareas, leer/escribir archivos, ejecutar herramientas ni modificar políticas. El inspector muestra explícitamente estas fronteras en el bloque *Privilege boundaries* de cada agente.
- **Seguridad del frontend:** en la aplicación real, el frontend nunca será autoridad de seguridad; cualquier solicitud de cambio de política deberá ser evaluada por `PermissionEngine` y el backend autorizado.

---

## 7. Edición de conexiones y política durante ejecuciones

Los permisos pueden editarse mediante tres mecanismos sincronizados:

1. **Inspector de conexión:** dos controles independientes (`A can send to B` y `B can send to A`) que determinan automáticamente las 4 configuraciones posibles (bidireccional, solo `A → B`, solo `B → A`, o sin conexión directa), con previsualización del cambio y botones `Apply` / `Cancel`.
2. **Creación de rutas inexistentes:** botón `Edit connections` en la cabecera o `+ Add connection` en el inspector de agente (lista pares desconectados y permite seleccionar cualquier par válido).
3. **Matriz `Permissions`:** cada celda fuera de la diagonal edita una única ruta dirigida; los cambios se marcan como pendientes hasta confirmar con `Apply changes` o descartar con `Cancel`.

Semántica conservadora durante ejecuciones:

- Al confirmar un cambio mientras la ejecución está en curso (`Running`), `Pause & Apply` pausa la simulación, incrementa la revisión de política simulada (`v1 → v2`), registra un evento `policy.updated` y **cancela inmediatamente** cualquier mensaje en tránsito cuya ruta haya sido revocada (registrando el rechazo en el historial y actualizando las métricas).
- `Reset` reinicia la ejecución (contadores, eventos, estados y animaciones) **sin borrar** las políticas editadas por el usuario. Restablecer permisos a la topología original requiere la acción explícita `Restore default permissions` / `Reset defaults`.

---

## 8. Estados, ritmo de animaciones y gestión individual del ciclo de vida

### Estados del ciclo de vida de los agentes

Todos los nodos muestran indicador circular + texto explícito (nunca solo color): `Waiting`, `Ready`, `Working`, `Reporting`, `Pausing`, `Paused`, `Stopping`, `Stopped`, `Completed`, `Failed` y `Blocked`.

La interfaz distingue explícitamente entre solicitar una transición (`Pausing`, `Stopping`) y confirmarla (`Paused`, `Stopped`). En la futura aplicación real, ningún agente podrá mostrarse como pausado o detenido hasta recibir confirmación del backend autorizado.

### Velocidad, ritmo y control de reproducción (`0.5x`, `1x`, `2x`, `4x`)

- **Duración visual escalada por longitud (`2.2 s – 3.9 s` en `1x`):** `computeAnimationDurationMs(lengthPx)` ajusta la duración según la longitud real de la polilínea (`2200 ms` en aristas cortas como `of`/`df`/`bf`/`rf`, `~2605 ms` en aristas medias como `od`/`ob`/`rd`/`rb` y `3900 ms` en la ruta perimetral `or`). Esta duración representa claridad visual de la comunicación y **no mide latencia real de proveedores**.
- **Ritmo de oleadas:** las oleadas mantienen concurrencia real con escalonamiento suave (`180–440 ms` dentro de la oleada) y separación entre oleadas (`2800–4900 ms` en `1x`) suficiente para observar la salida, trayectoria, llegada y registro en `Activity` sin ocultar comunicaciones anteriores.
- **Selector de velocidad (`0.5x`, `1x`, `2x`, `4x`):** afecta de forma coherente al desplazamiento de mensajes (`MessageAnimator.setSpeed()`), a los intervalos entre eventos/oleadas y a las transiciones simuladas (`SimulatedDataSource.setPlaybackSpeed()`). Cambiar de velocidad en vuelo conserva exactamente el progreso acumulado (`elapsedMs / durationMs`) sin reiniciar mensajes, duplicar eventos, perder entregas ni alterar permisos o métricas reales.

### Animación concurrente (`MessageAnimator`)

- Cada mensaje en tránsito se renderiza con un token SVG independiente (`<g class="msg-token">`):
  - **Estela corta (`.msg-tail`):** sigue la polilínea real por detrás del punto, adaptándose a curvas y giros de 90°.
  - **Punto visible (`.msg-dot`):** identifica la posición actual del mensaje.
  - **Flecha orientada (`.msg-head`):** rotada dinámicamente según el ángulo tangente exacto de la trayectoria.
- **Carriles bidireccionales separados:** en conexiones bidireccionales, cada dirección se desplaza lateralmente hacia su carril derecho (`±5.5px`), evitando que mensajes simultáneos en sentidos opuestos se superpongan.
- **Múltiples mensajes en la misma dirección:** reciben desplazamiento lateral discreto y, si superan el límite visual por carril (`4`) o global (`20`), se agrupan con una insignia numérica (`+N`) sin perder ningún evento en el registro.
- **Pausa y cancelación:** `Pause` congela `elapsedMs` exactamente en su posición actual; `Continue` reanuda sin duplicar eventos; `Reset` y revocaciones eliminan inmediatamente los tokens SVG y detienen el bucle `requestAnimationFrame`.
- **Movimiento reducido (`prefers-reduced-motion: reduce`):** sustituye el desplazamiento continuo por indicadores estáticos de dirección y recuento (`→ N`, `← N`, `↔ N`) en el punto medio de la conexión.

### Gestión individual de subagentes (`Pause agent`, `Resume agent`, `Stop agent`)

El inspector de cada subagente incorpora controles compactos conectados al contrato `DashboardDataSource` (`pauseAgent`, `resumeAgent`, `stopAgent`), actualmente simulados sobre `SimulatedDataSource` sin iniciar ni detener procesos del sistema:

- **Protección del orquestador:** el `Orchestrator` principal no expone controles individuales de pausa/detención; se gestiona únicamente con los controles globales de ejecución y mantiene sus canales bidireccionales obligatorios.
- **Pausa individual (`Pause agent`):**
  1. Registra `agent.pause_requested` y cambia temporalmente el estado a `Pausing`.
  2. Deja de entregarle nuevas asignaciones; los mensajes entrantes autorizados se aplazan en una cola simulada acotada (`16` por agente, evento `message.deferred`) manteniendo intacta su topología de permisos.
  3. Captura el último estado conocido y genera un **resumen de continuidad (`ContinuitySummary`)** con `summaryId`, `agentId`, `taskId`, `taskStatus`, `lastKnownProgress`, `completedWork`, `pendingWork`, `artifactRefs`, `reason`, `validationStatus`, `contextVersionId` y `timestamp` (sin inventar trabajo completado ni incluir credenciales o historiales privados).
  4. Difunde el resumen simultáneamente mediante mensajes animados **solo** hacia el `Orchestrator` y los subagentes con permiso de envío vigente en `PolicyStore` (nunca hacia rutas denegadas), compartiendo un único `summaryId` (`continuity.summary_sent` / `continuity.summary_delivered`) sin duplicarlo como múltiples hallazgos independientes.
  5. Confirma el estado `Paused` (`agent.paused`) manteniendo visible el nodo y sus conexiones.
- **Reanudación individual (`Resume agent`):**
  - Solo se permite desde `Paused` (se rechaza explícitamente sobre agentes `Stopped`).
  - Conserva el contexto y el trabajo completado sin reiniciar la tarea desde cero.
  - Notifica al `Orchestrator`, reevalúa los mensajes aplazados contra la política vigente en `PolicyStore` (descartando con `Revoked before resume` cualquier ruta revocada durante la pausa) y desbloquea tareas que dependían del agente pausado.
- **Detención individual (`Stop agent`):**
  - Exige confirmación explícita en línea explicando que el agente dejará de recibir tareas, cancelará su ejecución simulada actual, conservará los resultados disponibles y no podrá reanudarse con `Resume` durante esa misma ejecución.
  - Al confirmar, pasa por `Stopping` (`agent.stop_requested`), cancela operaciones simuladas pendientes sin marcar tareas canceladas como completadas, preserva resultados previos, difunde un resumen final a destinatarios autorizados (señalando explícitamente cualquier limitación si el estado final está incompleto) y confirma `Stopped` (`agent.stopped`).
- **Agentes independientes y dependencias bloqueadas:** pausar o detener un subagente no detiene toda la demostración; los agentes independientes continúan normalmente, mientras que los subagentes que dependen del resultado de un agente pausado o detenido pasan a `Blocked` (`task.blocked_by_lifecycle`) sin simular resultados inexistentes.

### Diferencias entre simulación actual y ejecución real futura

- En `SimulatedDataSource`, las pausas, checkpoints y detenciones son transiciones deterministas en memoria.
- En la aplicación real futura (Fase 0.7+), `pauseAgent` dependerá de las capacidades reales del proveedor (pausa nativa o estrategia autorizada de checkpoint y cancelación cooperativa); `resumeAgent` distinguirá entre reanudar una sesión existente e iniciar una sesión nueva desde checkpoint; `stopAgent` distinguirá cancelación cooperativa de terminación efectiva del proceso, siempre validado por `PermissionEngine` en el backend.

---

## 9. Fuente de datos simulada (`SimulatedDataSource`)

Implementa el contrato `DashboardDataSource` sobre el escenario **"Build a settings panel"** con los **16 eventos originales** organizados en **8 oleadas (waves)** deterministas:

1. **Wave 1 (eventos 1–3):** `Orchestrator` despacha en paralelo hacia `Designer`, `Backend` y `Frontend`.
2. **Wave 2 (eventos 4–5):** `Designer` (`UI spec`) y `Backend` (`API contract`) entregan en paralelo a `Frontend`.
3. **Wave 3 (evento 6):** `Frontend → Designer` se evalúa en vivo contra `PolicyStore` (denegado por defecto; entregado si el usuario autorizó la ruta).
4. **Wave 4 (eventos 7–8):** intercambio simultáneo en sentidos opuestos sobre `Orchestrator ↔ Frontend`, incluyendo reutilización explícita de contexto (`Duplicate work avoided`).
5. **Wave 5 (evento 9):** `Orchestrator` solicita revisión a `Bug reviewer`.
6. **Wave 6 (eventos 10–13):** difusión simultánea en 4 direcciones del hallazgo compartido **`QA-01`** desde `Bug reviewer` hacia `Orchestrator`, `Designer`, `Frontend` y `Backend` (cada ruta se valida individualmente contra `PolicyStore`).
7. **Wave 7 (evento 14):** `Frontend` reporta la corrección de `QA-01` a `Bug reviewer`.
8. **Wave 8 (eventos 15–16):** `Bug reviewer` confirma la resolución de `QA-01` y `Orchestrator` completa la tarea.

Todas las métricas de este modo se etiquetan explícitamente como **`Simulated`** y los campos no observables (`Actual tokens / cost`) muestran **`Unknown`**, nunca `0` ni estimaciones inventadas.

---

## 10. Integración real en navegador (`0.8.0`) y separación del Control Center local

En `0.8.0` ([ADR-039](DECISIONS.md#adr-039)) se extrajeron únicamente las primitivas dependientes de plataforma de `src/core/` detrás de `src/core/platform.ts` (Node.js) y `src/core/platform.browser.ts` (navegador):

- `PermissionAuditLog` conserva referencias opacas HMAC-SHA256 usando `crypto.getRandomValues` (fail-closed) y RFC 2104 HMAC-SHA256 en navegador, con salida idéntica bit a bit a `node:crypto`.
- `TelemetryLog` usa `performance.now()` nativo del navegador; los tokens, coste, cuota y actividad humana permanecen honestamente en `Unknown`.
- `dashboard/scripts/build-demo.mjs` empaqueta `dist/core/` (sustituyendo `core/platform.js` por `core/platform.browser.js`) y `dist/browser/` dentro de `dashboard/src/uao-browser-core.js` y `demo/demo-bundle.js`, verificando en compilación la ausencia de módulos `node:*`, `Buffer.byteLength`, `CoreDataSource`, `/api/state`, `AcpProvider`, `AntigravityWslSmokeProvider`, `localhost` e `innerHTML`.
- El modo `LOCAL` (`src/control-center/local-server.ts` + `local-main.js` + `CoreDataSource`) permanece completamente separado y nunca se incluye en `demo/`.

---

## 11. Accesibilidad y seguridad del cliente

- **Teclado:** todos los nodos, áreas de impacto de conexiones (`stroke-width: 14`), pestañas, celdas de matriz, controles y filas de actividad son accesibles por teclado (`Tab`, `Enter`, `Space`) con foco visible (`2px solid var(--accent)`).
- **Sin dependencia exclusiva del color:** los estados usan texto + indicador circular; los mensajes usan dirección geométrica (estela + flecha tangente) como señal primaria.
- **Movimiento reducido:** soporte nativo de `prefers-reduced-motion: reduce`.
- **Protección XSS:** toda renderización utiliza `document.createElement` / `createElementNS` y `textContent`; no existe ningún uso de `innerHTML` en la base de código.
- **Persistencia local (`localStorage`):** opcional y limitada a preferencias no sensibles de la demo (rutas simuladas, zoom, filtro y posiciones de nodos), validada estrictamente en `loadLocalState()` antes de aplicarse y nunca considerada autorización real.

---

## 12. Limitaciones actuales y prerrequisitos de publicación de la Edición Web Pública (`0.8.6`)

- **Proveedor determinista simulado:** las salidas de tareas se generan localmente de forma determinista según la entrada del visitante (`BrowserSimulatedProvider`) y se identifican explícitamente como simuladas; no ejecuta inferencia LLM real ni realiza peticiones externas.
- **Semántica honesta de permisos en cliente:** `PermissionEngine` evalúa políticas reales (`allow`/`deny`, deny-by-default y precedencia de `deny`) dentro de la sesión del navegador y cancela mensajes en tránsito si una ruta se revoca, pero constituye un modelo funcional de sesión en cliente y **no** una frontera de seguridad frente a quien controla o modifica su propio navegador.
- **Sin métricas inventadas:** tokens, coste, cuota y actividad humana efectiva se muestran siempre como `Unknown`; `EfficiencySummary.savings` permanece `unknown` y las recomendaciones son consultivas (`applied: 0`).
- **Persistencia local por navegador (`0.8.4`):** el equipo, posiciones, rutas aplicadas, preferencias y versiones de texto del contexto se guardan en `localStorage` por origen y pueden exportarse/importarse en JSON (`uao-workspace.json`); las tareas, resultados, borradores, actividad y auditoría duran solo la sesión actual. Sin sincronización en backend ni almacenamiento de credenciales.
- **Límite visual de topología:** el lienzo admite hasta 8 agentes activos y conserva el `Orchestrator` como nodo coordinador obligatorio con canales bidireccionales.
- **Detección de `Proxy` en navegador:** `platformIsProxy` devuelve `false` en navegador al no existir primitiva nativa JS (`node:util/types.isProxy` se preserva íntegro en Node.js); las demás validaciones de objeto plano, prototipo, accesores, símbolos, ciclos y profundidad permanecen activas.
- **Integridad en 0.8.6.** La tarjeta y el inspector distinguen una recomendación caducada de una vigente. Efficiency muestra las vigentes según el núcleo. Una versión anterior sigue siendo válida si coincide y no se invalidó. El quinto paso exige una consulta de lectura satisfactoria con contexto y una copia cuyo resultado reutilizable proceda de esa tarea. La guía conserva el logro tras completarlo. Ver ADR-043. Pasaron 258 pruebas del núcleo y 41 del dashboard, más A–H con `node dashboard/tests/browser-integrity.mjs chromium` tras regenerar la demo. Se usa un perfil temporal y dos documentos del mismo origen.
- **Antecedentes de publicación en GitHub Pages (`0.8.5`):** el rediseño de `0.8.5` prioriza el grafo de comunicación desde la primera pantalla de escritorio, reorganiza el formulario de tareas (`New task`, `Assign to agent`, `Shared context (optional)`) y las tarjetas de estado, aclara la distinción consultiva entre duplicado posible, resultado reutilizable y tareas con efecto sobre estado, y preserva intactas la guía de 5 pasos y la persistencia/portabilidad de `0.8.4`. Los artefactos de `demo/` están verificados bajo `/universal-agent-orchestrator/` en Chromium headless (`1440×900`, `1366×768`, `760×900`, `390×844`, escenarios A–L) y con `node:test` (`39/39` pruebas del dashboard + `255/255` pruebas del núcleo = `294/294`). Quedan pendientes la validación independiente con personas, la licencia open source (ADR-007), la actualización autorizada de metadatos de `package.json` y la autorización expresa para commit, push y activación de GitHub Pages.

---

## 13. Instrucciones de compilación, previsualización y prueba

### Compilar el núcleo y regenerar la Edición Web Pública (LF determinista)

```bash
npm run build
node dashboard/scripts/build-demo.mjs
node --test dashboard/tests/dashboard.test.js
```

### Previsualización local estática (equivalente a GitHub Pages)

```bash
python -m http.server 8080 --directory demo
```

Abrir `http://127.0.0.1:8080/` (o directamente `demo/index.html` vía `file://`). Todas las rutas son relativas (`./dashboard.css`, `./demo-bundle.js`) y compatibles con despliegue bajo `/universal-agent-orchestrator/` en GitHub Pages.
