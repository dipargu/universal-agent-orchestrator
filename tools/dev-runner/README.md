# UAO — Development Queue Runner (`tools/dev-runner`)

Herramienta interna de desarrollo para ejecutar colas ordenadas y previamente autorizadas de prompts usando **Antigravity CLI (`agy`)** y **Codex CLI (`codex`)**.

> Prototipo interno separado del núcleo. Sus 58 pruebas locales usan repositorios temporales, Git y procesos controlados. La compatibilidad con respuestas reales y la facturación de los proveedores quedan pendientes de verificación. La plantilla está desautorizada y la puerta económica permanece cerrada.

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
│   ├── controller.ts            # Controlador de cola, pausa entre procesos y parada ante fallos definitivos
│   └── cli.ts                   # CLI minimalista (status, simulate, check-quota, run, pause, resume)
└── tests/
    ├── fixtures/                 # Procesos locales y telemetría simulada
    ├── dev-runner.test.ts        # 12 escenarios base
    └── hardening-regressions.test.ts  # 19 escenarios B01–B09 y 27 regresiones adicionales
```

El estado de ejecución, solicitudes de pausa, checkpoints y resultados se escriben por defecto en `tools/dev-runner/.runtime/` (ignorado por Git). El bloqueo de escritor único se vincula siempre a la raíz canónica del repositorio (`.git/uao-dev-runner.writer.lock`), independientemente de `--runtime-dir`.

---

## 2. Interfaces previstas y modelos configurados

### Referencia de CLI locales (`agy` 1.5.32 y `codex` 0.178.0)

| Capacidad | Antigravity CLI (`agy` 1.5.32) | Codex CLI (`codex` 0.178.0) |
|---|---|---|
| Ejecución headless | `agy -p <prompt> --output-format json --sandbox --disable-slash-commands` | `codex exec --json -C <dir> -s <workspace-write\|read-only> -` (prompt por stdin) |
| Modelo y esfuerzo | `--model <id> --effort <low\|medium\|high\|xhigh>` | `-m <id> -c model_reasoning_effort="<effort>"` |
| Modo solo lectura | `--sandbox --mode plan` | `-s read-only` |
| Reanudación de sesión | `--conversation <id>` | `codex exec resume --json -m <id> -c ... <session_id> -` |
| Consulta de cuota | `agy usage --json` (si no es verificable o hay contradicciones, se declara `unknown`) | Sin consulta implementada. `unknown` bloquea el piloto |
| Compactación oficial | `agy conversations compact --yes <id>` (ante umbral o agotamiento de contexto) | **No disponible** en CLI headless → sesión nueva desde checkpoint |

### Perfiles configurados (`config/queue.example.json`)

| Perfil | Proveedor | Identificador CLI | Esfuerzo permitido | Política inicial |
|---|---|---|---|---|
| `neon-medium` | `antigravity` | `gemini-4-neon-medium` | `medium` | Implementación habitual |
| `neon-high` | `antigravity` | `gemini-4-neon-high` | `high` | Implementación compleja |
| `carbon-medium` | `antigravity` | `gemini-4-carbon-medium` | `medium` | Tareas cuya dificultad justifique el cambio |
| `carbon-high` | `antigravity` | `gemini-4-carbon-high` | `high` | Tareas de alta dificultad |
| `astra-medium` | `codex` | `gpt-6.3-astra` | `medium` | Revisión sujeta a preflight |
| `astra-high` | `codex` | `gpt-6.3-astra` | `high` | Arquitectura y revisiones complejas |

---

## 3. Controles y límites

### Escritor único y recuperación manual

El controlador adquiere el bloqueo mediante creación exclusiva antes de inspeccionar Git para ejecutar o reanudar. La ruta deriva de la raíz real y de su directorio Git. Un subdirectorio sin `.git` se rechaza. Todo bloqueo existente impide adquirir otro, aunque parezca obsoleto. Para liberarlo se comparan contenido, dispositivo e inodo con el descriptor original.

1. Detener los intentos de arranque y evitar nuevas invocaciones durante la intervención.
2. Revisar la raíz, el propietario, el PID, la hora de inicio y el motivo registrado. Comprobar en Linux/WSL el controlador, su grupo y posibles descendientes de Git, npm y las CLI, incluidos procesos que pudieran haberse separado. La desaparición del PID padre es insuficiente.
3. Si queda alguna duda, conservar el bloqueo. Solo el propietario, tras verificar la inactividad, puede archivar las evidencias y retirar manualmente ese archivo concreto. Nunca sustituir un bloqueo en uso.
4. Revisar rama, HEAD, índice, archivos, estado y checkpoints. Un arranque interrumpido en `running`, una terminación incierta o una parada que exige decisión manual requieren una ejecución nueva autorizada tras resolver el incidente. Retirar el bloqueo por sí solo no habilita la cola.

La ejecución se limita a Linux/WSL. Se envían SIGTERM y, si hace falta, SIGKILL al grupo y se comprueba su terminación. Esto incluye implementación, revisión, compactación, consultas de cuota y procesos Git/npm. Si falta confirmación, se conservan el bloqueo y las evidencias disponibles, se exige intervención y la pausa queda en `requested`. No se lanza Git para crear un checkpoint en esa situación. Un proceso que abra otra sesión con `setsid` puede escapar al grupo. Los scripts de npm y las pruebas ejecutan código del repositorio. El sandbox sigue siendo necesario.

### Integridad y reanudación

- El primer arranque exige un árbol limpio en la rama esperada. Se comparan rama, HEAD, rutas, tipo, modo, contenido SHA-256, destinos de enlaces, estado Git y modo/OID del índice. Se cubren archivos rastreados y nuevos visibles para Git. Los artefactos ignorados como `dist/` y `dist-test/` quedan fuera de esa comparación. Los directorios protegidos se verifican también de forma recursiva. Se rechazan entradas de índice ocultas o sin fusionar.
- La tarea conserva su `baselineSnapshot` original. La cola solo avanza `validatedBaseline` con la instantánea que devuelve el validador tras verificar que sigue idéntica después de las comprobaciones. Una revisión de solo lectura debe corresponder al mismo contenido. Antes de otra tarea se compara de nuevo el árbol con esa línea base.
- Se mantienen el control de alcance, documentación, secretos y huellas de manifiestos, configuraciones y archivos protegidos. Son obligatorios `git diff --check` con y sin `--cached`, `npm run build`, `npm run typecheck` y `npm test` con contador verificable. Una alteración durante estas comprobaciones impide la promoción. Las instantáneas solo detectan diferencias observables entre capturas.
- Cada checkpoint guarda aparte `pendingSnapshot`. Al reanudar, el mismo bloqueo protege la comprobación de esa instantánea y de su vínculo SHA-256 con estado, configuración, tarea y prompt. Cualquier divergencia detiene el arranque y conserva los archivos. Antes de cada entrega se comprueban los bytes de la especificación que se usarán. Se verifican perfil conjunto, contadores, historial y resultados. Las huellas detectan incoherencias, pero quien tenga escritura sobre todo el entorno podría alterar datos y huellas.
- `pause` publica un identificador nuevo en `pause-request.json`. Solo el escritor actualiza `state.json`. El controlador propaga la cancelación, espera la detención, guarda el trabajo pendiente cuando procede y confirma la generación atendida. `resume` ignora únicamente esa generación. Si llega otra solicitud se vuelve a pausar. El estado anterior a estos campos se debe archivar para inspección, sin migración automática.
- Un fallo definitivo detiene toda la cola, incluidas las tareas independientes, y bloquea dependientes. Se conservan historial, contadores, cambios y checkpoint. `failed` es terminal. El propietario revisa el trabajo pendiente, resuelve los cambios y, si corresponde, autoriza una cola nueva con estado separado y árbol limpio. `resume` sirve para pausas recuperables.

### Respuestas, cuota y piloto supervisado

- La captura está limitada por defecto a 1 MiB por flujo. Se rechazan salidas truncadas o incompletas. Los fixtures de Codex requieren texto del último turno y `turn.completed` terminal. Los de Antigravity exigen `completed` o `success` explícito y un único contenido reconocible. Se valida el texto completo antes de redactar y resumir la revisión a 600 caracteres. La primera línea debe ser exactamente `VERDICT: APPROVE` o `VERDICT: REJECT`, sin otro veredicto. Los formatos reales siguen sin confirmarse.
- Los códigos de error estructurados se contrastan con las demás señales. Seguridad y autenticación tienen prioridad. La prosa del agente y un 429 aislado no confirman cuota agotada. El piloto detiene la ejecución ante agotamiento, límite de frecuencia o incertidumbre. No hay cambio automático de proveedor. Cualquier selección futura exige autorización explícita y cumplimiento de las condiciones de uso correspondientes.
- La recuperación de contexto permanece en el proveedor original. Antigravity puede compactar y Codex puede empezar una sesión nueva desde checkpoint. El límite es `max(1, maxCorrectiveAttempts)`, con un máximo de dos. Las correcciones por errores de ejecución o validación también están limitadas a dos.
- Antes de implementar y revisar se exige cuota disponible verificable, consulta correcta y `paidCreditsUsed: "confirmed_zero"`. Cualquier indicador positivo reconocido prevalece. Valores negativos, contradictorios o inválidos bloquean la ejecución. Los datos ausentes se declaran `unknown`. El adaptador real de Codex carece de consulta previa y queda bloqueado, incluso como revisor. La telemetría positiva de disponibilidad en las pruebas procede de un doble local.
- Para un primer piloto hacen falta revisión independiente favorable, autorización específica del propietario, supervisión directa, una tarea acotada y comprobación externa de modelos, condiciones y facturación. El propietario debe verificar créditos de pago y facturación automática desactivados antes de marcar `ownerVerifiedBillingSettings: true` y `authorized: true`. Esa verificación manual y la telemetría disponible no garantizan gasto cero. No se debe iniciar el piloto si falta evidencia ni usar la Fase 0.5 como prueba.

## 4. Comandos exactos de utilización

### Compilar, comprobar tipos y ejecutar pruebas simuladas (0 consumo de cuota)

```bash
npm run dev-runner:build
npm run dev-runner:typecheck
npm run dev-runner:test
```

### Operación de la CLI

Si un estado local antiguo carece de huellas válidas, la simulación lo rechazará. Se puede inspeccionar solo la plantilla mediante `npm run dev-runner -- simulate --config tools/dev-runner/config/queue.example.json --runtime-dir tools/dev-runner/.runtime/simulation-h01-h09` con una ruta sin uso. Esta comprobación no valida ni migra el estado anterior.

Antes del piloto, comprobar que `npm test` devuelve el número de casos individuales. Si el entorno informa únicamente del número de archivos, el umbral de 129 bloqueará la validación. Para contrastar el recuento local se puede ejecutar `node --test --experimental-test-isolation=none "dist-test/tests/*.test.js"` tras compilar las pruebas. Esta comprobación adicional no sustituye a la obligatoria.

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
```
