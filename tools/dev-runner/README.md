# UAO — Development Queue Runner (`tools/dev-runner`)

Herramienta interna de desarrollo para ejecutar colas ordenadas y previamente autorizadas de prompts usando **Antigravity CLI (`agy`)** y **Codex CLI (`codex`)**.

> **Importante:** esta herramienta es un prototipo interno de desarrollo y caso de uso real para el futuro UAO. **No forma parte del núcleo (`src/`), no constituye una funcionalidad terminada del producto y no añade dependencias de runtime.** Todas las garantías descritas a continuación han sido verificadas mediante **31 pruebas simuladas** (`tools/dev-runner/tests/`) sin consumo de cuota real; las ejecuciones con proveedores reales siguen sujetas a una prueba controlada previa y revisión independiente.

---

## 1. Arquitectura

```text
tools/dev-runner/
├── tsconfig.json                # Compilación TS estricta separada -> dist-dev-runner/
├── config/queue.example.json    # Plantilla de cola (authorized: false y budget gate bloqueado)
├── prompts/example-task.md      # Plantilla de especificación Markdown
├── src/
│   ├── types.ts                 # Contratos de cola, baselines, checkpoints, cuotas, pausa y métricas
│   ├── security.ts              # Redacción/escaneo de secretos, alcance, árboles SHA-256 recursivos y lock canónico
│   ├── process-runner.ts        # Ejecución sin shell, grupos de procesos Linux/WSL, confirmación de terminación y truncado
│   ├── quota.ts                 # Clasificación estructurada conservadora (cuota, rate limit, contexto, auth, seguridad)
│   ├── adapters/
│   │   ├── types.ts             # Interfaz CliAdapter
│   │   ├── antigravity.ts       # Adaptador headless de Antigravity CLI (`agy`) con validación estricta JSON
│   │   └── codex.ts             # Adaptador headless de Codex CLI (`codex`) con validación estricta JSONL
│   ├── checkpoint.ts            # Checkpoints vinculados por SHA-256, validación en runtime y escritura atómica
│   ├── validator.ts             # Validación independiente (baselines por contenido, integridad pre/post, checks y veredictos)
│   ├── queue-store.ts           # Validación estricta de cola (DAG, IDs, checks obligatorios, budgetPolicy) y estado persistente
│   ├── controller.ts            # Controlador de cola, pausa entre procesos, failover único y parada ante fallos definitivos
│   └── cli.ts                   # CLI minimalista (status, simulate, check-quota, run, pause, resume)
└── tests/
    ├── fixtures/fake-cli.mjs    # Doble de proceso determinista para pruebas sin consumo de cuota
    ├── dev-runner.test.ts       # 12 pruebas base de flujo, failover, pausa y seguridad
    └── hardening-regressions.test.ts  # 19 regresiones específicas de los bloqueantes B01-B09
```

El estado de ejecución, solicitudes de pausa, checkpoints y resultados se escriben por defecto en `tools/dev-runner/.runtime/` (ignorado por Git). El bloqueo de escritor único se vincula siempre a la raíz canónica del repositorio (`.git/uao-dev-runner.writer.lock`), independientemente de `--runtime-dir`.

---

## 2. Capacidades verificadas de las CLI y modelos configurados

### Capacidades CLI locales (`agy` 1.5.32 y `codex` 0.178.0)

| Capacidad | Antigravity CLI (`agy` 1.5.32) | Codex CLI (`codex` 0.178.0) |
|---|---|---|
| Ejecución headless | `agy -p <prompt> --output-format json --sandbox --disable-slash-commands` | `codex exec --json -C <dir> -s <workspace-write\|read-only> -` (prompt por stdin) |
| Modelo y esfuerzo | `--model <id> --effort <low\|medium\|high\|xhigh>` | `-m <id> -c model_reasoning_effort="<effort>"` |
| Modo solo lectura | `--sandbox --mode plan` | `-s read-only` |
| Reanudación de sesión | `--conversation <id>` | `codex exec resume --json -m <id> -c ... <session_id> -` |
| Consulta de cuota | `agy usage --json` (si no es verificable o hay contradicciones, se declara `unknown`) | **No disponible** en CLI headless → se declara `unknown` hasta error confirmado |
| Compactación oficial | `agy conversations compact --yes <id>` (ante umbral o agotamiento de contexto) | **No disponible** en CLI headless → sesión nueva desde checkpoint |

### Perfiles de modelos confirmados (`config/queue.example.json`)

| Perfil | Proveedor | Identificador CLI | Esfuerzo permitido | Política inicial |
|---|---|---|---|---|
| `neon-medium` | `antigravity` | `gemini-4-neon-medium` | `medium` | Implementación habitual |
| `neon-high` | `antigravity` | `gemini-4-neon-high` | `high` | Implementación compleja |
| `carbon-medium` | `antigravity` | `gemini-4-carbon-medium` | `medium` | Tareas cuya dificultad justifique el cambio |
| `carbon-high` | `antigravity` | `gemini-4-carbon-high` | `high` | Tareas de alta dificultad |
| `astra-medium` | `codex` | `gpt-6.3-astra` | `medium` | Revisión independiente y respaldo autorizado |
| `astra-high` | `codex` | `gpt-6.3-astra` | `high` | Arquitectura y revisiones complejas |

---

## 3. Garantías efectivas y limitaciones técnicas

### Protección del trabajo del propietario y baselines (B01)
- Toda ejecución nueva exige un árbol de trabajo limpio; si existen cambios previos no validados, la ejecución se rechaza sin modificar ni restaurar ningún archivo del propietario.
- El validador usa `git status --porcelain=v1 -z --untracked-files=all`, `git ls-files --stage -z` y `lstat`/SHA-256 para capturar existencia, tipo (archivo/symlink), hash del contenido en disco e `indexOid` en el índice (soportando espacios, cambios staged/unstaged, archivos nuevos, eliminaciones y renombrados).
- Las modificaciones de tareas previamente validadas permanecen en el árbol de trabajo como `validatedBaseline` para tareas posteriores sin realizar commits automáticos; los cambios de una tarea fallida **nunca** se promueven a línea base válida.
- Los cambios adicionales sobre archivos ya modificados, los symlinks que escapen del alcance o los archivos modificados durante una revisión de solo lectura se detectan y rechazan. Cualquier error de Git detiene la validación.

### Integridad de validaciones independientes (B02)
- Antes de ejecutar cualquier comando de validación (`npm`), el runner verifica recursivamente las huellas SHA-256 de `package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.test.json`, `tools/dev-runner/tsconfig.json`, `tools/dev-runner/src/`, `tools/dev-runner/config/` y `tools/dev-runner/tests/`, además de la rama y el commit `HEAD`.
- Si se detecta cualquier alteración en archivos protegidos, rama o `HEAD`, **la validación se detiene inmediatamente sin ejecutar `npm`**.
- Las cuatro comprobaciones mínimas obligatorias (`git_diff_check` sobre cambios unstaged y staged, `npm_build`, `npm_typecheck` y `npm_test`) no pueden omitirse ni dejarse vacías. Si `npm test` no reporta un contador de pruebas verificable o cae por debajo de `minTestCount`, la tarea se bloquea.
- Tras las comprobaciones se vuelve a verificar la integridad de archivos protegidos, rama y `HEAD`.
- **Diferencia entre aislamiento técnico y restricciones del prompt:** las instrucciones del prompt son orientativas y no constituyen un límite de seguridad. Además, los scripts de `npm` y las pruebas también ejecutan código arbitrario del repositorio; las comprobaciones de integridad no sustituyen al aislamiento del entorno (sandbox del SO/CLI).

### Escritor único y ciclo de vida de procesos (B03)
- El bloqueo de escritor único se crea de forma atómica (`O_EXCL`/`wx`) en `.git/uao-dev-runner.writer.lock` sobre la raíz canónica (`realpath`) del repositorio, impidiendo escritores simultáneos incluso con distintos `--runtime-dir`.
- La ejecución real está restringida a **Linux y WSL** (`process.platform === "linux"`), donde los procesos hijos se lanzan en su propio grupo de procesos (`detached: true`) y reciben `SIGTERM` -> `SIGKILL` sobre todo el grupo (`-pgid`), confirmando su terminación (incluyendo detección de estado zombie en `/proc`) antes de liberar el turno.
- Limitación conocida: los grupos de procesos no controlan procesos que creen una nueva sesión (`setsid`). Si la terminación no puede confirmarse o si un archivo de bloqueo está corrupto, el runner pausa la cola y marca el bloqueo para intervención manual.

### Pausa, reanudación y fallos definitivos (B04, B05)
- La pausa entre procesos usa un archivo de control separado (`pause-request.json`). Solo el controlador que posee el bloqueo escribe `state.json`.
- Cuando se ejecuta `pause` con un escritor activo, el estado pasa a `pauseState: "requested"`; el controlador activo detecta la solicitud, propaga `AbortSignal` a ejecución, compactación, revisión y comprobaciones, guarda un checkpoint coherente y confirma `pauseState: "confirmed"`.
- `resume` adquiere el bloqueo canónico antes de modificar el estado y rechaza reanudaciones concurrentes.
- Ante un fallo definitivo (implementación o validación tras agotar el máximo de 2 intentos correctivos), **toda la cola se detiene inmediatamente** (incluso para tareas independientes posteriores), se bloquean las dependientes, se conservan los cambios pendientes para inspección y se exige decisión manual explícita (`--acknowledge-failure`) para reanudar.

### Cuotas, agotamiento de contexto y validación de salidas (B06, B07)
- La clasificación de errores opera únicamente sobre campos estructurados de error y `stderr` (nunca sobre prosa arbitraria del agente) y distingue: `quota_exhausted`, `rate_limited`, `context_exhausted`, `security_denial`, `auth_failure`, `malformed_output`, `execution_error`, `timeout`, `cancelled` y `validation_failed`.
- Un HTTP 429 genérico o señales contradictorias se clasifican de forma conservadora (`rate_limited`), nunca como `quota_exhausted`. Las denegaciones de seguridad y fallos de autenticación **nunca** provocan cambio de proveedor.
- El cambio automático de proveedor ocurre como máximo **una vez por tarea** y exclusivamente ante agotamiento de cuota confirmado con proveedor alternativo autorizado. Si ambos proveedores están agotados, la cola se pausa.
- Ante `context_exhausted`, nunca se cambia de proveedor: en Antigravity se usa `agy conversations compact --yes <id>` cuando es compatible y, en Codex (o si falla la compactación), se inicia una sesión nueva desde el checkpoint respetando el límite de intentos.
- Se rechazan JSON vacíos (`{}`), salidas truncadas (`stdoutTruncated`), flujos JSONL de Codex sin evento terminal `turn.completed`, y respuestas de revisión sin un único encabezado exacto `VERDICT: APPROVE` o `VERDICT: REJECT` en la primera línea.

### Integridad de estado, checkpoints y presupuesto adicional de 0 € (B08, B09)
- La configuración autorizada y cada archivo de prompt se vinculan mediante huellas SHA-256 persistidas en `state.json` y en cada checkpoint. Tanto `state.json` como los checkpoints se validan en runtime y se escriben atómicamente; cualquier corrupción o modificación posterior a la autorización detiene la ejecución.
- Los identificadores de tarea se validan restrictivamente (`^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$`) para evitar saltos de ruta.
- El campo `paidCreditsUsed` es tri-estado (`"unknown" | "confirmed_zero" | "confirmed_used"`): nunca usa `false` ni `0` como sustituto de telemetría desconocida ni estima costes.
- **Limitación económica y puerta previa:** las CLI no garantizan programáticamente el gasto cero. Antes de habilitar una ejecución real, el propietario debe verificar externamente la facturación y suscripción (créditos de pago y facturación automática desactivados) y activar `budgetPolicy.ownerVerifiedBillingSettings: true` además de marcar `authorized: true` en cada tarea. Esta confirmación manual es una precondición operativa, **no una garantía técnica de gasto cero**.

---

## 4. Comandos exactos de utilización

### Compilar, comprobar tipos y ejecutar pruebas simuladas (0 consumo de cuota)

```bash
npm run dev-runner:build
npm run dev-runner:typecheck
npm run dev-runner:test
```

### Operación de la CLI

```bash
# Simular (dry-run): valida configuración, rama, puerta de presupuesto, árbol limpio y prompts
npm run dev-runner -- simulate --config tools/dev-runner/config/queue.example.json

# Consultar estado actual de la cola
npm run dev-runner -- status --config tools/dev-runner/config/queue.example.json

# Consultar cuotas oficiales (declara "unknown" si no es verificable)
npm run dev-runner -- check-quota --config tools/dev-runner/config/queue.example.json

# Ejecutar tareas autorizadas (requiere authorized: true y budgetPolicy.ownerVerifiedBillingSettings: true)
npm run dev-runner -- run --config <ruta-cola-autorizada.json>

# Solicitar pausa desde otra terminal y reanudar sin repetir tareas completadas
npm run dev-runner -- pause --config <ruta-cola-autorizada.json> --reason "Pausa manual"
npm run dev-runner -- resume --config <ruta-cola-autorizada.json>

# Reanudar explícitamente tras revisar un fallo definitivo
npm run dev-runner -- resume --config <ruta-cola-autorizada.json> --acknowledge-failure
```
