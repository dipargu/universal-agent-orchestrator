# AGENTS.md

Fuente canónica de instrucciones para cualquier agente (humano o IA) que trabaje en este repositorio. Si este archivo entra en conflicto con otro documento, prevalecen las reglas de aquí.

## 1. Contexto

- Proyecto: Universal Agent Orchestrator (UAO).
- Objetivo de producto: plataforma universal de orquestación multiagente, agnóstica de proveedor, diferenciada por **maximizar la calidad del desarrollo por token consumido**, no por ejecutar muchos agentes en paralelo.
- Meta de entrega: **Hack Club Clanker** — MVP funcional, open source y con demo web pública antes del **31 de diciembre de 2026**, con presupuesto adicional de **0 €**.
- Entornos de trabajo: Windows y Linux (Node.js >= 22, bajo consumo de recursos).
- Fase actual: **0.4-B completada y validada** (`build`, `typecheck` y 129 pruebas en 29 suites). Siguiente fase planificada: **0.5 — Contexto compartido y detección de trabajo redundante** (pendiente de autorización explícita antes de modificar código del producto).

## 2. Reglas de alcance

Mientras no se autorice explícitamente la siguiente fase de `docs/ROADMAP.md`:

- No iniciar fases ni funcionalidades no autorizadas (0.5 a 1.0-MVP ni elementos Post-MVP como SQLite, MCP, scheduler avanzado o FreeLLMAPI).
- No integrar proveedores reales ni instalar dependencias sin autorización expresa.
- No solicitar claves API ni usar modelos o servicios de pago (presupuesto adicional de 0 €).
- No inventar funcionalidades implementadas ni métricas.
- No acceder a otros proyectos ni modificar archivos fuera de este repositorio.
- No modificar ni eliminar la configuración histórica de OpenCode (`opencode.jsonc`) ni ampliar permisos de la configuración de agentes.
- No usar `sudo` ni instalar servicios globales.
- No crear subagentes sin autorización explícita y justificación de valor real.
- No realizar commits, pushes ni publicar el repositorio sin autorización explícita.
- Solicitar autorización antes de instalar cualquier dependencia.

## 2.1 Metodología permanente

- **Ejecutores intercambiables:** Codex y Antigravity CLI sobre el mismo contrato de trabajo.
- **Un ejecutor por defecto:** delegar únicamente cuando aporte valor demostrable.
- **Nivel de razonamiento:** `Medium` de forma habitual; `High` solo para tareas complejas.
- **Reutilización de contexto y caché:** evitar lecturas e investigaciones duplicadas.
- **Eficiencia con calidad:** maximizar la calidad por token consumido sin sacrificar rigor técnico.
- **Presupuesto adicional:** 0 €.

## 2.2 Reglas de ejecución de la cola interna (`tools/dev-runner/`)

- La cola interna es una herramienta interna de desarrollo en `tools/dev-runner/`, separada del núcleo (`src/`) y sin dependencias de runtime. No constituye una funcionalidad terminada del producto.
- Solo ejecuta tareas previamente especificadas y marcadas con `authorized: true` cuando además `budgetPolicy.ownerVerifiedBillingSettings: true` (precondición manual de 0 € adicionales, no garantía técnica) y el árbol de trabajo parte limpio; nunca genera ni autoriza tareas de forma autónoma.
- Mantiene un único escritor activo por repositorio mediante bloqueo canónico atómico en `.git/uao-dev-runner.writer.lock` (independiente de `--runtime-dir`), restringido a Linux/WSL para gestionar grupos de procesos y confirmar su terminación; prohíbe invocaciones recursivas (`UAO_DEV_RUNNER_ACTIVE=1`) o delegaciones entre agentes.
- Soporta pausa entre procesos mediante archivo de control separado (`pause-request.json`), distinguiendo pausa solicitada (`requested`) y confirmada (`confirmed`), reservando la escritura de `state.json` al controlador propietario del bloqueo.
- Rechaza ejecutarse en `main`/`master`, `HEAD` desacoplado o fuera de la rama esperada; mantiene siempre el sandbox de las CLI sin flags YOLO ni `sudo`.
- El informe de éxito del agente nunca basta por sí solo: valida salidas estructuradas sin truncado, verifica integridad SHA-256 recursiva de archivos y directorios protegidos **antes y después** de ejecutar las comprobaciones obligatorias (`git diff --check` unstaged/staged, `npm run build`, `npm run typecheck`, `npm test` con contador verificable), alcance por contenido/índice, secretos y revisión independiente con veredicto único estricto.
- Distingue `quota_exhausted`, `rate_limited`, `context_exhausted`, `security_denial`, `auth_failure`, `malformed_output`, `execution_error`, `timeout`, `cancelled` y `validation_failed`. Solo ante agotamiento de cuota confirmado permite como máximo **un cambio automático de proveedor por tarea** si el alternativo está autorizado; ante `context_exhausted` compacta en Antigravity o abre sesión nueva desde checkpoint en Codex sin cambiar de proveedor. Si la cuota o el uso de créditos de pago no son verificables, se declaran `unknown`.
- Ante un fallo definitivo (o tras agotar el máximo de **dos intentos correctivos**), guarda checkpoint vinculado por SHA-256, bloquea dependientes, **detiene toda la cola** (incluso tareas independientes), conserva los cambios pendientes sin promoverlos a línea base válida y exige decisión manual (`--acknowledge-failure`).
- Nunca ejecuta `git commit`, `git push`, `git merge`, `git reset` ni eliminación de ramas automáticamente.

## 3. Stack y convenciones

- Node.js >= 22, TypeScript estricto, ESM (`"type": "module"`, `module: NodeNext`).
- Gestor de paquetes: npm. Mantener `package-lock.json` versionado.
- Cero dependencias de runtime salvo autorización expresa.
- Pruebas con `node:test` y `node:assert/strict`; evitar frameworks añadidos.
- Código, identificadores, comentarios y mensajes de commit en inglés; documentación en español.
- Contratos en `src/contracts/`, sin lógica de negocio ni dependencias externas (incluidos los contratos de permisos en `src/contracts/permission.ts`). Núcleo en memoria en `src/core/`.
- Los permisos se evalúan con `PermissionEngine` de forma determinista, síncrona y sin LLM. La identidad (`Subject`) procede siempre de una frontera de confianza y nunca del contenido de una tarea.
- Los registros mutables son internos del núcleo; los consumidores usan vistas de solo lectura y métodos autorizados de `TaskEngine`. No crear actores administradores implícitos ni vías alternativas que omitan la autorización.
- Timestamps en ISO 8601 UTC; identificadores como `string` opacos en esta fase.
- Prohibido `any` implícito o explícito sin justificación; usar `unknown` en fronteras y validar.
- Respetar `readonly` en los contratos: los datos que cruzan fronteras no se mutan.
- No añadir abstracciones, carpetas ni archivos vacíos sin necesidad demostrable.

## 3.1 Comentarios y mensajes de commit

### Comentarios de código

- Escribir todos los comentarios en inglés sencillo, directo y profesional.
- Preferir comentarios breves de una línea; evitar emojis, adornos visuales, referencias a fases o prompts y explicaciones que repitan lo que ya dice el código.
- Documentar decisiones no evidentes y la finalidad de bloques importantes.
- Conservar advertencias críticas sobre invariantes, concurrencia, fronteras de confianza, permisos, confidencialidad, comportamiento de proveedores, casos límite y directivas de herramientas.

### Mensajes de commit

- Escribirlos en inglés, concretos y fáciles de entender.
- Describir los cambios importantes realizados evitando mensajes genéricos o vocabulario innecesariamente complejo.
- Usar prefijos como `fix(core)`, `feat(ui)` o `docs` cuando aporten contexto útil.

## 4. Comandos obligatorios

```bash
npm run build
npm run typecheck
npm test
```

Antes de declarar una tarea terminada, los tres deben pasar. Nunca inventar ni copiar resultados de pruebas: ejecutar los comandos y reportar la salida real.

## 5. Flujo de trabajo

1. Leer este archivo, `README.md` y los documentos relevantes de `docs/`.
2. Revisar `git status` y no sobrescribir trabajo ajeno.
3. Hacer cambios pequeños, enfocados y revisables.
4. Añadir o actualizar pruebas para cada contrato o comportamiento nuevo.
5. Actualizar `docs/DECISIONS.md` si se toma una decisión arquitectónica.
6. Ejecutar build, typecheck y tests.
7. Reportar archivos modificados, resultados reales, limitaciones y siguiente paso.

Si falta autorización o hay ambigüedad de alcance: detenerse y preguntar.

## 6. Definition of Done

- `npm run build`, `npm run typecheck` y `npm test` pasan sin errores.
- Los cambios respetan el alcance de la fase autorizada.
- La documentación refleja el estado real.
- No se añadieron dependencias ni abstracciones innecesarias.
- No se crearon commits ni se hizo push sin autorización.

## 7. Seguridad

- Nunca incluir secretos, claves o tokens en el repositorio.
- Mantener `.env` y variantes fuera de Git; documentar variables en `.env.example` si llega a ser necesario.
- Aplicar mínimo privilegio y confirmar antes de comandos destructivos.
- Registrar en `docs/DECISIONS.md` cualquier decisión que afecte a permisos, ejecución o datos.
