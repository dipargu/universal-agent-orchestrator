# AGENTS.md

Fuente canónica de instrucciones para cualquier agente (humano o IA) que trabaje en este repositorio. Si este archivo entra en conflicto con otro documento, prevalecen las reglas de aquí.

## 1. Contexto

- Proyecto: Universal Agent Orchestrator.
- Objetivo: plataforma universal de orquestación multiagente, agnóstica de proveedor.
- Entorno de referencia: Linux Mint, 2 vCPU, 8 GB RAM, Node.js 26, presupuesto inicial 0 €.
- Fase actual: **0.4-A — PA-1 (motor de permisos) y PA-2 (enforcement y encapsulación) implementados**, pendiente de validación manual de `build`, `typecheck` y pruebas. PA-3 a PA-6 no están autorizados.

## 2. Reglas de alcance

Mientras no se autorice otra fase:

- Mantener la Fase 0.4-A acotada a PA-1 y PA-2: contratos y motor de permisos, encapsulación de registros, vistas de solo lectura, frontera de autorización en `TaskEngine`, tooling, documentación y pruebas.
- No implementar PA-3 a PA-6, auditoría persistente, autorización de lecturas, dashboard, MCP, persistencia/SQLite, memoria, timeout ni scheduler avanzado.
- No integrar proveedores reales ni instalar FreeLLMAPI.
- No solicitar claves API ni usar modelos o servicios de pago.
- No acceder a otros proyectos ni modificar archivos fuera de este repositorio.
- No modificar `opencode.jsonc` ni ampliar permisos de la configuración de agentes.
- No usar `sudo` ni instalar servicios globales.
- No crear subagentes sin autorización explícita y verificación de permisos técnicos y modelo gratuito efectivo.
- No realizar commits ni pushes sin autorización explícita.
- Solicitar autorización antes de instalar cualquier dependencia.

## 3. Stack y convenciones

- Node.js >= 22, TypeScript estricto, ESM (`"type": "module"`, `module: NodeNext`).
- Gestor de paquetes: npm. Mantener `package-lock.json` versionado.
- Cero dependencias de runtime salvo autorización expresa.
- Pruebas con `node:test` y `node:assert/strict`; evitar frameworks añadidos.
- Código e identificadores en inglés; documentación en español.
- Contratos en `src/contracts/`, sin lógica de negocio ni dependencias externas (incluidos los contratos de permisos en `src/contracts/permission.ts`). Núcleo en memoria en `src/core/`.
- Los permisos se evalúan con `PermissionEngine` de forma determinista, síncrona y sin LLM. La identidad (`Subject`) procede siempre de una frontera de confianza y nunca del contenido de una tarea.
- Los registros mutables son internos del núcleo; los consumidores usan vistas de solo lectura y métodos autorizados de `TaskEngine`. No crear actores administradores implícitos ni vías alternativas que omitan la autorización.
- Timestamps en ISO 8601 UTC; identificadores como `string` opacos en esta fase.
- Prohibido `any` implícito o explícito sin justificación; usar `unknown` en fronteras y validar.
- Respetar `readonly` en los contratos: los datos que cruzan fronteras no se mutan.
- No añadir abstracciones, carpetas ni archivos vacíos sin necesidad demostrable.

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
