# AGENTS.md

Fuente canónica de instrucciones para cualquier agente (humano o IA) que trabaje en este repositorio. Si este archivo entra en conflicto con otro documento, prevalecen las reglas de aquí.

## 1. Contexto

- Proyecto: Universal Agent Orchestrator (UAO).
- Objetivo de producto: plataforma universal de orquestación multiagente, agnóstica de proveedor, diferenciada por **maximizar la calidad del desarrollo por token consumido**, no por ejecutar muchos agentes en paralelo.
- Meta de entrega: **Hack Club Clanker** — MVP funcional, open source y con demo web pública antes del **31 de diciembre de 2026**, con presupuesto adicional de **0 €**.
- Entornos de trabajo: Windows y Linux (Node.js >= 22, bajo consumo de recursos).
- **0.5-A-R a 0.5-C-R completadas y aprobadas** (ADR-032 a ADR-034; defecto residual en `#stillValid` corregido en 0.6-A). **0.6-A** (ADR-035), **0.6-B / 0.6-B-R** (ADR-036: `AcpProvider`, procedencia explícita B-03 y primer smoke CLI aislado en WSL2 `uaosmoke`), **0.7-A** (ADR-037: Control Center HTTP local monousuario en loopback separado de `demo/`), **0.7.2** offline (ADR-038: puente restringido Windows-a-WSL2 `AntigravityWslSmokeProvider`), **0.8.0 a 0.9.4** (ADR-039 a ADR-049: Edición Web Pública Funcional en navegador sobre el núcleo real con proveedor determinista simulado, guía interactiva, persistencia local/portabilidad `uao-workspace` v1, interfaz adaptable, grafo extensible, paneles acoplables, demostración interactiva de valor y auditoría de seguridad/privacidad) y **preparación open source de `1.0.0`** (ADR-050: licencia `Apache-2.0`, `NOTICE`, `THIRD_PARTY_NOTICES.md`, documentación bilingüe y comunitaria, flujos CI/Pages y plan de remediación de privacidad en `docs/PUBLISHING.md`) completadas. El repositorio público y GitHub Pages (`https://dipargu.github.io/universal-agent-orchestrator/`) están desplegados y verificados. No ejecutar inferencia real ni iniciar **0.6-C** ni nuevas publicaciones/releases sin autorización expresa. `tools/dev-runner/` permanece temporalmente aparcado.

## 2. Reglas de alcance

Mientras no se autorice explícitamente la siguiente fase de `docs/ROADMAP.md`:

- No iniciar fases ni funcionalidades no autorizadas (p. ej. `0.6-C`, `0.8+` Remote Control, publicación `1.0.0` / GitHub Pages ni elementos Post-MVP como SQLite, MCP, scheduler avanzado o FreeLLMAPI).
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
- **Prompts concisos y contexto reutilizado:** usar instrucciones específicas por tarea, reutilizar contexto verificado y evitar escaneos redundantes del repositorio.
- **Validación automatizada y auditorías por hito:** ejecutar validación automatizada (`git diff --check`, `build`, `typecheck`, pruebas y generación de `demo/` cuando aplique) tras cada implementación; reservar las auditorías independientes para hitos mayores. No se utilizará LLM Council para el MVP.
- **Versionado pre-lanzamiento flexible:** asignar versiones pre-lanzamiento (`0.x.y`) de forma flexible según el trabajo y el tiempo restantes; reservar la versión **`1.0.0`** exclusivamente para la entrega final de Hack Club Clanker.
- **Prioridad al producto funcional:** priorizar integraciones operativas sobre infraestructura especulativa o innecesaria.
- **Seguridad no negociable:** preservar todas las comprobaciones obligatorias de seguridad independientemente del perfil de eficiencia.
- **Eficiencia con calidad:** maximizar la calidad por token consumido sin sacrificar rigor técnico.
- **Presupuesto adicional:** 0 €.

## 2.2 Reglas de ejecución de la cola interna (`tools/dev-runner/`)

- La cola interna es una herramienta interna de desarrollo en `tools/dev-runner/`, separada del núcleo (`src/`) y sin dependencias de runtime. No constituye una funcionalidad terminada del producto.
- Solo ejecuta tareas previamente especificadas y marcadas con `authorized: true` cuando además `budgetPolicy.ownerVerifiedBillingSettings: true` (precondición manual de 0 € adicionales, no garantía técnica) y el árbol de trabajo parte limpio; nunca genera ni autoriza tareas de forma autónoma.
- En Linux/WSL adquiere en exclusiva `.git/uao-dev-runner.writer.lock` sobre la raíz canónica antes de ejecutar o reanudar. Nunca recupera automáticamente un bloqueo existente. El propietario comprueba controlador, grupos y descendientes antes de retirarlo manualmente según `tools/dev-runner/README.md`. Se prohíben invocaciones recursivas y delegaciones.
- Solo el escritor actualiza `state.json`. Cada solicitud de `pause-request.json` se identifica por separado. Tras cancelar y confirmar la terminación de los procesos activos se permite confirmar la pausa. Si la terminación es incierta, se conserva el bloqueo y se exige intervención manual. Los grupos de procesos tienen límites de aislamiento.
- Rechaza `main`, `master`, HEAD desacoplado o rama inesperada. Mantiene el sandbox de las CLI sin flags YOLO ni `sudo`.
- Verifica perfil conjunto, historial, contadores y huellas de configuración, tarea, prompt y checkpoint. Al reanudar exige que el trabajo pendiente coincida con su instantánea. Mantiene aparte la base original de la tarea y la última validada de la cola.
- Exige salidas terminales completas y veredicto único en revisiones. Comprueba alcance, secretos, documentación, archivos protegidos, rama, HEAD, contenido e índice. Solo promueve la instantánea verificada antes y después de `git diff --check` unstaged/staged, build, typecheck y pruebas con contador.
- Para el piloto supervisado se exige revisión independiente previa, autorización explícita, cuota disponible y gasto adicional cero verificables para implementación y revisión. Cualquier consumo confirmado prevalece. Una consulta fallida, contradictoria o desconocida detiene la ejecución. No hay cambio automático de proveedor. La recuperación de contexto se limita al mismo proveedor.
- Un fallo definitivo detiene toda la cola y bloquea dependientes. Se conservan cambios, historial y contadores sin promoción. Como máximo se permiten dos correcciones. Solo se reanudan pausas recuperables. Tras un fallo terminal el propietario debe revisar el trabajo y autorizar expresamente una nueva ejecución si procede.
- Nunca ejecuta `git commit`, `git push`, `git merge`, `git reset` ni eliminación de ramas automáticamente.

## 3. Stack y convenciones

- Node.js >= 22, TypeScript estricto, ESM (`"type": "module"`, `module: NodeNext`).
- Gestor de paquetes: npm. Mantener `package-lock.json` versionado.
- Cero dependencias de runtime salvo autorización expresa.
- Pruebas con `node:test` y `node:assert/strict`; evitar frameworks añadidos.
- Código, identificadores, comentarios y mensajes de commit en inglés; documentación en español.
- Contratos en `src/contracts/`, sin lógica de negocio ni dependencias externas (incluidos los contratos de permisos en `src/contracts/permission.ts` y contexto compartido en `src/contracts/context.ts`). Núcleo en memoria en `src/core/`.
- Los permisos se evalúan con `PermissionEngine` de forma determinista, síncrona y sin LLM. La identidad (`Subject`) procede siempre de una frontera de confianza y nunca del contenido de una tarea.
- Los registros mutables y el almacén de contexto compartido (`SharedContextStore`) son internos del núcleo; los consumidores usan vistas congeladas de solo lectura (`taskRegistry`, `agentRegistry`, `providerRegistry`, `auditLog`, `contextStore`) y métodos autorizados de `TaskEngine`. No crear actores administradores implícitos ni vías alternativas que omitan la autorización.
- Los archivos fuente de `dashboard/` y los artefactos generados de `demo/` mantienen finales de línea LF deterministas (`.gitattributes` y `dashboard/scripts/build-demo.mjs`).
- Timestamps en ISO 8601 UTC; identificadores como `string` opacos en esta fase.
- Registrar solo hechos internos comprobados. Medir duraciones con reloj monotónico, filtrar antes de agregar y preservar simulación, cobertura y valores desconocidos. No atribuir tiempo humano ni generar heartbeats.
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
