# UAO — Development Queue Runner (`tools/dev-runner`)

Herramienta interna de desarrollo para ejecutar colas ordenadas y previamente autorizadas de prompts usando **Antigravity CLI (`agy`)** y **Codex CLI (`codex`)**.

> **Importante:** esta herramienta es un prototipo interno de desarrollo y caso de uso real para el futuro UAO. **No forma parte del núcleo (`src/`) ni añade dependencias de runtime al producto.**

---

## 1. Arquitectura

```text
tools/dev-runner/
├── tsconfig.json                # Compilación TS estricta separada -> dist-dev-runner/
├── config/queue.example.json    # Plantilla de cola (authorized: false por defecto)
├── prompts/example-task.md      # Plantilla de especificación Markdown
├── src/
│   ├── types.ts                 # Contratos de cola, checkpoints, cuotas, validación y métricas
│   ├── security.ts              # Redacción/escaneo de secretos, alcance, hashes SHA-256 y lock de escritor único
│   ├── process-runner.ts        # Ejecución segura sin shell, timeouts y cancelación (SIGTERM -> SIGKILL)
│   ├── quota.ts                 # Clasificación de cuota, auth, seguridad y errores de ejecución
│   ├── adapters/
│   │   ├── types.ts             # Interfaz CliAdapter
│   │   ├── antigravity.ts       # Adaptador headless de Antigravity CLI (`agy`)
│   │   └── codex.ts             # Adaptador headless de Codex CLI (`codex`)
│   ├── checkpoint.ts            # Generación y carga de checkpoints estructurados + prompts de continuación
│   ├── validator.ts             # Validación independiente (rama, alcance, archivos protegidos, docs, secretos, checks y revisión)
│   ├── queue-store.ts           # Validación estricta de cola (DAG sin ciclos) y persistencia atómica de estado
│   ├── controller.ts            # Controlador de ejecución, failover único de cuota, pausa y reanudación
│   └── cli.ts                   # CLI minimalista (status, simulate, check-quota, run, pause, resume)
└── tests/
    ├── fixtures/fake-cli.mjs    # Doble de proceso determinista para pruebas sin consumo de cuota
    └── dev-runner.test.ts       # Suite de pruebas con node:test
```

Los archivos temporales, estado de ejecución, locks, checkpoints y resultados se escriben por defecto en `tools/dev-runner/.runtime/` (ignorado por Git).

---

## 2. Capacidades verificadas de las CLI instaladas

Verificadas localmente sobre **Antigravity CLI `1.5.32`** y **Codex CLI `0.178.0`**:

| Capacidad | Antigravity CLI (`agy` 1.5.32) | Codex CLI (`codex` 0.178.0) |
|---|---|---|
| Ejecución headless | `agy -p <prompt> --output-format json --sandbox --disable-slash-commands` | `codex exec --json -C <dir> -s <workspace-write\|read-only> -` (prompt por stdin) |
| Modelo y esfuerzo | `--model <id> --effort <low\|medium\|high\|xhigh>` | `-m <id> -c model_reasoning_effort="<effort>"` |
| Modo solo lectura | `--sandbox --mode plan` | `-s read-only` |
| Reanudación de sesión | `--conversation <id>` | `codex exec resume --json -m <id> -c ... <session_id> -` |
| Consulta de cuota | `agy usage --json` (si el formato no incluye porcentaje verificable o falla, se declara `unknown`) | **No disponible** en CLI headless → se declara `unknown` hasta error de cuota confirmado en ejecución |
| Compactación oficial | `agy conversations compact --yes <id>` (en sesiones inactivas al superar umbral configurable) | **No disponible** en CLI headless → alternativa conservadora: sesión nueva desde checkpoint |

### Verificación obligatoria de modelos antes de una cola real

El runner no inventa identificadores de modelo. Antes de ejecutar una cola real, sustituye los marcadores `REPLACE_WITH_VERIFIED_*` en tu archivo de cola por los identificadores reales verificados en tu entorno:

```bash
agy models
```

---

## 3. Comandos de utilización

### Compilar, comprobar tipos y ejecutar pruebas simuladas (0 consumo de cuota)

```bash
npm run dev-runner:build
npm run dev-runner:typecheck
npm run dev-runner:test
```

### Operación de la CLI

```bash
# Simular (dry-run): valida configuración, rama, prompts y muestra el plan sin ejecutar agentes
npm run dev-runner -- simulate --config tools/dev-runner/config/queue.example.json

# Consultar estado actual de la cola
npm run dev-runner -- status --config tools/dev-runner/config/queue.example.json

# Consultar cuotas oficiales (declara "unknown" si no es verificable)
npm run dev-runner -- check-quota --config tools/dev-runner/config/queue.example.json

# Ejecutar tareas autorizadas (requiere authorized: true en cada tarea)
npm run dev-runner -- run --config <ruta-cola-autorizada.json>

# Pausar y reanudar sin repetir tareas completadas
npm run dev-runner -- pause --config <ruta-cola-autorizada.json> --reason "Pausa manual"
npm run dev-runner -- resume --config <ruta-cola-autorizada.json>
```

---

## 4. Salvaguardas de seguridad y limitaciones conocidas

- **Escritor único:** protegido mediante guardia en memoria y lockfile atómico (`writer.lock`) con comprobación de PID vivo.
- **Sin rama `main`:** el controlador rechaza ejecutarse en `main`, `master`, `HEAD` desacoplado o cualquier rama distinta a `expectedBranch`.
- **Sin flags YOLO:** se bloquean explícitamente `--dangerously-skip-permissions`, `--dangerously-bypass-approvals-and-sandbox` y `danger-full-access`.
- **Protección del runner y comprobaciones:** se calculan hashes SHA-256 antes y después de cada turno y se rechaza cualquier modificación en `tools/dev-runner/src/`, `tools/dev-runner/config/`, `package.json` o `tsconfig*.json`.
- **Sin commits ni merges automáticos:** el runner nunca ejecuta `git commit`, `git push`, `git merge` ni borrado de ramas.
- **Limitaciones documentadas:**
  1. `codex` 0.178.0 no ofrece consulta previa de cuota ni compactación headless; el runner declara cuota `unknown` y usa sesiones nuevas con checkpoints.
  2. `agy usage --json` requiere acceso de red y escritura en `~/.gemini/antigravity-cli`, por lo que dentro de entornos restringidos devolverá estado `unknown`.
  3. Las restricciones dentro del prompt complementan, pero no sustituyen, al sandbox de la CLI ni a la validación independiente posterior al turno.
