# Backlog de ideas

Propuestas del propietario registradas para planificación. **No son compromisos del MVP** ni autorizan implementación: cada una requiere autorización expresa de su fase. Las fases son orientativas cuando la propuesta necesita investigación. La secuencia vigente está en [ROADMAP.md](ROADMAP.md).

Estados: **Planned** (incorporada a planificación), **Candidate** (requiere estudio), **Deferred** (aplazada), **Rejected as proposed** (descartada en su formulación actual). Ninguna entrada implica una aprobación adicional del propietario.

## Integración de agentes

| ID | Descripción | Estado | Fase | Dependencias | Justificación | Riesgos / límites |
| --- | --- | --- | --- | --- | --- | --- |
| INT-01 | Integración progresiva con Codex, Antigravity, Claude Code, Cursor, Trae y otros clientes compatibles. | Planned | 0.6+ | Contratos de proveedor, permisos, procedencia de adaptadores (B-03). | Cubrir los clientes que usa el propietario. | No se promete compatibilidad universal; cada capacidad se verifica por cliente. |
| INT-02 | Investigar Agent Client Protocol (ACP) antes de construir adaptadores específicos. | Planned | 0.6 | INT-01. | Evitar adaptadores a medida innecesarios. | Puede no cubrir todos los clientes ni las garantías de UAO. |
| INT-03 | Conexión mediante APIs externas oficialmente compatibles. | Planned | 0.6+ | INT-05. | Vía soportada por los proveedores. | Costes y cuotas; sin eludir restricciones de proveedor. |
| INT-04 | Compatibilidad con agentes y modelos locales. | Candidate | 0.6+ | INT-01. | Local-first y coste cero. | Capacidades y consumo difíciles de verificar. |
| INT-05 | Configuración segura y sencilla de cuentas y credenciales. | Planned | 0.6 | Gestión de secretos. | Requisito de seguridad previo a proveedores reales. | Sin cookies de sesión ni mecanismos que eludan restricciones de proveedor. |
| INT-06 | Visualización configurable de consumo, cuotas, umbrales y restablecimiento. | Planned | 0.6–0.7 | Telemetría 0.5-B, INT-01. | La cuota hoy es `unknown`. | Los proveedores pueden no exponer cuota verificable. |
| INT-07 | Investigar la conexión directa entre chats convencionales de IA y UAO (MCP u otras integraciones autorizadas). | Candidate | 1.1+ | Permisos y fronteras de confianza estables. | Ampliar el alcance de uso. | MCP está fuera del MVP; superficie de ataque nueva. |

## Eficiencia

| ID | Descripción | Estado | Fase | Dependencias | Justificación | Riesgos / límites |
| --- | --- | --- | --- | --- | --- | --- |
| EFF-01 | Perfiles Economy, Balanced y Quality. | Planned | Implementación progresiva tras 0.5-C | Motor de eficiencia ([ADR-033](DECISIONS.md#adr-033)), proveedores reales. | Ajustar calidad y recursos sin cambiar las garantías de seguridad. | Sin comportamiento real aún; ningún perfil relaja permisos ni integridad. |
| EFF-02 | Presupuestos por subagente. | Planned | Preparación en 0.6 | INT-01, INT-06. | Controlar consumo por unidad de trabajo. | No todos los proveedores permiten límites estrictos; distinguir límites estrictos de presupuestos orientativos. |
| EFF-03 | Reserva de recursos para continuidad. | Candidate | 0.6+ | EFF-02. | La continuidad no debe depender de un último mensaje con la cuota agotada. | Reserva no verificable en algunos proveedores. |
| EFF-04 | Checkpoints y transferencia autorizada de progreso. | Planned | Evolución de la continuidad existente | Contexto compartido, permisos. | Retomar trabajo sin repetirlo. | Revalidar permisos y vigencia al reanudar. |
| EFF-05 | Reanudación o reasignación tras agotar presupuesto, según políticas previamente autorizadas. | Candidate | 0.6+ | EFF-02, EFF-04. | Evitar pérdida de trabajo. | Nunca debe ampliar presupuesto o privilegios sin autorización. |
| EFF-06 | Prompt Compiler especializado en formalizar instrucciones y vocabulario técnico. | Candidate | 1.1+ | Métricas de calidad por token. | Reducir ambigüedad y tokens. | Coste del propio compilador; riesgo de alterar el significado. |
| EFF-07 | Comandos personalizados similares a `/compact` o `/btw`. | Deferred | 1.1+ | Interfaz de control (0.7). | Comodidad de uso. | Sin valor para el MVP. |

## Comunicación inteligente

| ID | Descripción | Estado | Fase | Dependencias | Justificación | Riesgos / límites |
| --- | --- | --- | --- | --- | --- | --- |
| COM-01 | Modo no molestar por agente. | Planned | 0.7+ | Control Center. | Reducir interrupciones. | Debe permitir canales autorizados. |
| COM-02 | Colas de mensajes con prioridades y entrega en puntos seguros. | Planned | 0.7+ | COM-01. | Orden de entrega predecible. | Complejidad de estado y entrega. |
| COM-03 | Prioridades P0, P1, P2 y P3 como propuesta inicial configurable. | Candidate | 0.7+ | COM-02. | Vocabulario común. | La prioridad solo altera el orden de entrega, nunca concede permisos. |
| COM-04 | Clasificación determinista de mensajes cuando sea posible. | Candidate | 0.7+ | COM-02. | Evitar coste de modelos. | Cobertura limitada. |
| COM-05 | Escalado al orquestador solo ante ambigüedad relevante. | Candidate | 0.7+ | COM-04. | Minimizar consumo. | Definir "relevante" sin heurísticas opacas. |
| COM-06 | Límites, caducidad y deduplicación de mensajes. | Candidate | 0.7+ | COM-02. | Evitar acumulación. | Perder mensajes útiles si los límites son estrictos. |
| COM-07 | Protección contra abuso de prioridades. | Candidate | 0.7+ | COM-03. | Evitar saturación. | Requiere cuotas por emisor. |
| COM-08 | Canales de emergencia previamente autorizados. | Candidate | 0.7+ | COM-03. | Avisos críticos. | Sin saltarse permisos de comunicación. |
| COM-09 | Saltar permisos de comunicación por urgencia (formulación original). | Rejected as proposed | — | — | Debilita la seguridad. | Sustituida por COM-03 y COM-08. |
| COM-10 | Agente dedicado a clasificar todos los mensajes como arquitectura predeterminada. | Rejected as proposed | — | — | Coste y complejidad. | Se mantiene la clasificación determinista (COM-04). |

## Control remoto

| ID | Descripción | Estado | Fase | Dependencias | Justificación | Riesgos / límites |
| --- | --- | --- | --- | --- | --- | --- |
| REM-01 | Acceso privado y autenticado desde móvil. | Planned | 0.8 | Control Center, autenticación de `Subject`. | Supervisión fuera del equipo. | Superficie de red nueva. |
| REM-02 | Investigar Tailscale, WireGuard y alternativas privadas compatibles. | Candidate | 0.8 | REM-01. | Evitar exponer puertos. | Dependencias externas y licencias. |
| REM-03 | Notificaciones móviles y de escritorio. | Planned | 0.8+ | COM-02. | Atención oportuna. | Privacidad del contenido. |
| REM-04 | Gestión remota de tareas, aprobaciones y configuraciones autorizadas. | Planned | 0.8 | REM-01. | Control sin acceso físico. | Solo operaciones administrativas concretas y limitadas. |
| REM-05 | Cambios de modo de ejecución bajo políticas que preserven las protecciones. | Candidate | 0.8+ | REM-04. | Flexibilidad operativa. | Nunca desactivar protecciones. |
| REM-06 | Reconexión, idempotencia y recuperación conforme a [ADR-031](DECISIONS.md#adr-031). | Planned | 0.8 | REM-01. | Evitar efectos duplicados. | Distinguir solicitud, autorización y efecto. |
| REM-07 | Activación remota de YOLO. | Rejected as proposed | — | — | Elude protecciones. | — |
| REM-08 | Puerto público protegido solo con contraseña. | Rejected as proposed | — | — | Exposición inaceptable. | Alternativa: REM-02. |
| REM-09 | Terminal remota arbitraria como funcionalidad del MVP. | Rejected as proposed | — | — | Riesgo excesivo. | Alternativa: REM-04. |

## Interfaces y aplicación de escritorio

| ID | Descripción | Estado | Fase | Dependencias | Justificación | Riesgos / límites |
| --- | --- | --- | --- | --- | --- | --- |
| UI-01 | Tres interfaces (escritorio, web, CLI) sobre el mismo núcleo y los mismos controles de seguridad. | Candidate | 0.7 prepara la arquitectura | Control Center. | Un único núcleo evita duplicar lógica. | No debe retrasar un MVP local funcional. |
| UI-02 | Evaluar Tauri con Rust para el cliente de escritorio, conservando TypeScript/Node para UAO Core y reutilizando el dashboard. | Candidate | 0.9 (prototipo si hay margen) | UI-01. | Cliente ligero. | No migrar el núcleo a Rust; empaquetar Node como proceso auxiliar está sin estudiar. |
| UI-03 | Aplicación instalable. | Candidate | 1.0–1.1 | UI-02, estabilidad. | Facilidad de adopción. | Solo si es suficientemente estable. |
| UI-04 | Bandeja del sistema y capacidades nativas adicionales. | Deferred | Post-MVP | UI-03. | Comodidad. | — |

## Experiencia de usuario

| ID | Descripción | Estado | Fase | Dependencias | Justificación | Riesgos / límites |
| --- | --- | --- | --- | --- | --- | --- |
| UX-01 | Compatibilidad progresiva con Windows, Linux y macOS. | Candidate | Progresiva | Pruebas por plataforma. | Alcance de uso. | No anunciar soporte sin pruebas. |
| UX-02 | Personalización mediante temas. | Candidate | Post-MVP | Dashboard. | Preferencias del usuario. | Mantener la identidad visual actual. |
| UX-03 | Configuración visual avanzada. | Deferred | Post-MVP | UX-02. | Personalización exhaustiva. | Sin valor para el MVP. |
| UX-04 | Accesibilidad. | Candidate | 0.9 | Dashboard. | Uso inclusivo. | Verificar, no declarar. |
| UX-05 | Configuración sencilla y documentación de inicio rápido. | Planned | 0.9 | INT-05. | Primera ejecución clara. | — |

## Skill Manager

| ID | Descripción | Estado | Fase | Dependencias | Justificación | Riesgos / límites |
| --- | --- | --- | --- | --- | --- | --- |
| SKL-01 | Catálogo de skills con recomendaciones por especialidad, compatibilidad por proveedor, instalación voluntaria, procedencia, licencias, versiones verificables y activación selectiva. | Deferred | 1.1 (adelanto opcional a 0.9.1 solo si no retrasa el MVP) | LIC-03, INT-01. | Decisión aprobada del propietario ([ADR-032](DECISIONS.md#adr-032)). | Revisar procedencia, licencias y permisos; sin ampliación unilateral de privilegios. |

## Publicación, identidad y cumplimiento

| ID | Descripción | Estado | Fase | Dependencias | Justificación | Riesgos / límites |
| --- | --- | --- | --- | --- | --- | --- |
| PUB-01 | README principal en inglés con traducción inicial al español y otras según recursos. | Planned | 0.9–1.0 | MVP estable. | Alcance de la comunidad. | No reconstruir ahora el README. |
| PUB-02 | Capturas reales, guía de instalación, documentación de contribución y comunicación responsable de vulnerabilidades. | Planned | 0.9–1.0 | PUB-01. | Requisitos de publicación. | Sin contenido artificialmente extenso. |
| PUB-03 | Identidad visual propia y logo reconocible (coordinación, eficiencia, agentes). | Planned | 0.9 | — | Evitar estética genérica. | No se diseña todavía. |
| LIC-01 | Selección de licencia open source (evaluar MIT y Apache 2.0). | Planned | Antes de 1.0 | Autorización del propietario. | Requisito de publicación. | Sin decisión definitiva ni licencia añadida. |
| LIC-02 | Revisión de código y recursos de terceros, atribuciones y posibles conflictos de marcas y nombres. | Planned | 0.9 | LIC-01. | Cumplimiento. | Sin investigación jurídica realizada. |
| LIC-03 | Licencias de skills y condiciones de uso de proveedores. | Candidate | 0.9 / 1.1 | SKL-01, INT-01. | Evitar incumplimientos. | — |
| LIC-04 | Privacidad, gestión segura de credenciales, accesibilidad y cookies o seguimiento si resultan aplicables. | Planned | 0.9 | INT-05. | Requisito de lanzamiento. | No asumir las obligaciones de una plataforma comercial. |
| LIC-05 | Textos legales cuando sean necesarios y veracidad de las afirmaciones de rendimiento y ahorro. | Candidate | 1.0 | Metodología de ahorro ([ADR-033](DECISIONS.md#adr-033)). | Evitar afirmaciones sin base. | No afirmar cumplimiento legal sin comprobarlo. |
