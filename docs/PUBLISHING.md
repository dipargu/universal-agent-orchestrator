# Guía de publicación, activación en GitHub y plan de privacidad (`1.0.0`)

Este documento detalla los pasos manuales exactos que el propietario debe revisar y ejecutar para publicar **Universal Agent Orchestrator (UAO) 1.0.0** como repositorio open source con la **Edición Web Pública** (`demo/`) en GitHub Pages (`/universal-agent-orchestrator/`), manteniendo presupuesto adicional de **0 €**.

**Estado actual:** Todos los archivos de preparación están listos en el árbol de trabajo de `feature/release-1.0.0`. **No se ha ejecutado ningún commit, push, cambio de visibilidad, reescritura de historial ni despliegue en GitHub Pages.**

---

## 1. Artefactos estáticos de la Edición Web Pública (`demo/`)

La Edición Web Pública se compone únicamente de tres archivos estáticos deterministas con finales de línea LF:

- `demo/index.html` — referencias estrictamente relativas (`./dashboard.css`, `./demo-bundle.js`), sin peticiones externas ni scripts remotos.
- `demo/dashboard.css` — estilos completos con tipografía del sistema.
- `demo/demo-bundle.js` — bundle IIFE que ejecuta el núcleo real de UAO (`dist/core/` con `platform.browser.js` + `dist/browser/` + `dashboard/src/`), validado en compilación contra `node:*`, `Buffer.byteLength`, `CoreDataSource`, `/api/state`, `AcpProvider`, `AntigravityWslSmokeProvider`, `child_process` e `innerHTML`.

## 2. Verificación local obligatoria antes de integrar en `main`

```bash
npm ci
npm run build
npm run typecheck
npm test
node dashboard/scripts/build-demo.mjs
node --test dashboard/tests/dashboard.test.js
node dashboard/tests/browser-integrity.mjs "C:\Program Files\Google\Chrome\Application\chrome.exe"
git diff --check
```

Confirmar que ejecutar `node dashboard/scripts/build-demo.mjs` dos veces produce archivos byte a byte idénticos y que `git diff --exit-code -- demo/ dashboard/src/uao-browser-core.js` sale con código `0`.

---

## 3. Plan reversible de remediación de privacidad del historial Git (BLOQUEANTE antes de hacer público el repositorio)

La auditoría de `0.9.4` confirmó que no hay secretos reales ni rutas personales en archivos rastreados ni en el historial, pero detectó metadatos de correo electrónico personal (`2` direcciones distintas no-noreply) en commits históricos a lo largo de `45` commits totales en las referencias actuales.

### 3.1 Referencias que requieren revisión

Actualmente existen `22` referencias en el repositorio (sin etiquetas/tags):

- **11 ramas locales (`refs/heads/*`):** `main`, `feature/context-sharing`, `feature/dashboard-design`, `feature/dockable-panels-0.9.2`, `feature/efficiency-demo-0.9.3`, `feature/graph-workspace-0.9.1`, `feature/real-agent-integration`, `feature/release-1.0.0`, `feature/release-readiness-0.9.4`, `feature/shared-context`, `feature/ui-redesign-0.9.0`.
- **11 referencias remotas (`refs/remotes/origin/*`):** `HEAD` y las 10 ramas equivalentes en `origin`.
- **Etiquetas (`refs/tags/*`):** ninguna actualmente (verificar con `git tag -l` antes de ejecutar).
- **Otros elementos a revisar:** `git stash list`, reflogs locales y cualquier rama o Pull Request histórico en GitHub.

### 3.2 Copia de seguridad privada e inmutable (paso obligatorio)

Antes de cualquier reescritura, crear un espejo completo (`--mirror`) fuera del directorio de trabajo y conservarlo en ubicación privada:

```bash
git clone --mirror https://github.com/dipargu/universal-agent-orchestrator.git ../uao-private-backup.git
```

No modificar nunca `../uao-private-backup.git`: permite restaurar el historial exacto en caso de cualquier discrepancia.

### 3.3 Reescritura reversible en un clon de trabajo separado (`git-filter-repo`)

Trabajar siempre sobre un **clon limpio separado** (nunca directamente sobre la copia de seguridad):

1. Configurar en GitHub **Settings → Emails → Keep my email addresses private** y obtener la dirección oficial `<ID>+<usuario>@users.noreply.github.com`.
2. Configurar Git local para futuros commits:
   ```bash
   git config user.email "<ID>+<usuario>@users.noreply.github.com"
   ```
3. Crear un archivo `mailmap.txt` temporal (fuera del repositorio) mapeando las direcciones antiguas a la dirección GitHub noreply:
   ```text
   <Nombre Público> <<ID>+<usuario>@users.noreply.github.com> <<correo-anterior-1>>
   <Nombre Público> <<ID>+<usuario>@users.noreply.github.com> <<correo-anterior-2>>
   ```
4. Clonar desde la copia de seguridad a un directorio temporal de saneamiento y ejecutar `git-filter-repo`:
   ```bash
   git clone --no-local ../uao-private-backup.git ../uao-sanitized
   cd ../uao-sanitized
   git filter-repo --mailmap ../mailmap.txt --force
   ```
5. Si no se necesitan ramas históricas de desarrollo en el repositorio público, conservar solo `main` (o sanear explícitamente todas las ramas que vayan a publicarse).

### 3.4 Verificación obligatoria del historial saneado

Antes de sustituir ningún remoto ni abrir el repositorio al público:

1. **Identidad exacta de árboles y contenido:** comprobar que el árbol `HEAD` de `../uao-sanitized` es idéntico byte a byte al `HEAD` original (`diff -r --exclude=.git` vacío).
2. **Ausencia de correos no deseados en todas las referencias:**
   ```bash
   git log --all --format='%an <%ae> | %cn <%ce>' | sort -u
   ```
   Confirmar que solo aparece la dirección noreply deseada en autor y committer de todos los commits y ramas.
3. **Verificación técnica completa en el clon saneado:** ejecutar `npm ci`, `npm run build`, `npm run typecheck`, `npm test`, `node dashboard/scripts/build-demo.mjs`, `node --test dashboard/tests/dashboard.test.js` y `browser-integrity.mjs`.

### 3.5 Riesgos y limitaciones conocidas

- **Cambio total de hashes de commit:** reescribir metadatos de autor/committer altera el SHA-1 de cada commit reescrito y de todos sus descendientes.
- **Clones locales existentes:** cualquier clon previo divergirá y deberá volver a clonarse desde el repositorio saneado.
- **Referencias históricas en documentación:** los hashes cortos citados en `docs/ROADMAP.md`, `CHANGELOG.md` o `docs/DECISIONS.md` (p. ej. `e030ee9`, `1d3bbf5`) corresponden al historial pre-publicación y dejarán de resolver si se reescriben; conviene anotarlo o actualizarlos tras la reescritura.
- **Limitaciones de los remotos en GitHub:** un `git push --force` no garantiza la eliminación inmediata de objetos inalcanzables, referencias de PR o cachés internas en GitHub. Si el repositorio actual ha permanecido siempre privado y sin forks, la vía más limpia es crear un repositorio público limpio a partir del clon saneado (o solicitar limpieza de caché tras force-push antes de hacerlo público).

---

## 4. Ajustes manuales obligatorios en GitHub (al autorizar la publicación)

Ejecutar en este orden cuando el propietario apruebe el lanzamiento:

1. **Seguridad del repositorio (antes o inmediatamente al hacerlo público):**
   - **Settings → Code security → Private vulnerability reporting:** habilitar y verificar que `https://github.com/dipargu/universal-agent-orchestrator/security/advisories/new` abre correctamente el formulario privado.
   - **Settings → Code security → Secret scanning & Push protection:** habilitar ambas protecciones (recordando que son defensa en profundidad y no garantizan detectar cualquier credencial posible).
   - **Settings → Branches → Branch protection rules (`main`):** exigir Pull Request (si aplica) y que el check `CI / Build, Test, and Browser Integrity` pase antes de fusionar, y restringir force-pushes en `main`.
2. **Apariencia y comunidad:**
   - Configurar **About**, **Website** (`https://dipargu.github.io/universal-agent-orchestrator/`), **Topics** y subir el **Social preview** aprobado (`docs/assets/uao-social-preview.png`, `1280×640` PNG, `66,9 KB`) en **Settings → General → Social preview**, según [`docs/RELEASE_NOTES_1.0.0.md`](RELEASE_NOTES_1.0.0.md).
   - Crear las etiquetas definidas en [`docs/RELEASE_NOTES_1.0.0.md`](RELEASE_NOTES_1.0.0.md).
   - Habilitar **Settings → Features → Discussions** y publicar el mensaje de bienvenida preparado.
3. **Primer despliegue manual de GitHub Pages (`demo/`):**
   - Ir a **Settings → Pages → Build and deployment → Source** y seleccionar **GitHub Actions**.
   - Verificar que `main` tiene verde el flujo **CI** (`.github/workflows/ci.yml`).
   - Ir a **Actions → Deploy Public Web Edition to GitHub Pages → Run workflow** seleccionando explícitamente la rama **`main`**.
   - Confirmar que los dos jobs (`build-and-verify` y `deploy`) finalizan en verde y que se publica únicamente `demo/`.

---

## 5. Verificaciones posteriores al despliegue público

Una vez publicada `https://dipargu.github.io/universal-agent-orchestrator/`, verificar manualmente en navegador real:

1. Carga HTTP `200` de `/universal-agent-orchestrator/`, `./dashboard.css` y `./demo-bundle.js`.
2. Pestaña **Network**: **0 peticiones externas** a dominios de terceros.
3. Pestaña **Console**: **0 errores** y **0 excepciones no controladas**.
4. **Interactive value demo** (5 etapas), guardado local sobre HTTPS (`Workspace · Saved`), exportación/importación JSON y paneles acoplables en escritorio y móvil.
5. Verificar que el enlace del selector de issues hacia `security/advisories/new` funciona con Private Vulnerability Reporting activo.
6. **Activación posterior opcional (en un PR/commit posterior autorizado):**
   - Descomentar el bloque `push: branches: [main]` en `.github/workflows/pages.yml` si se desean despliegues automáticos tras futuros cambios en `main`.
   - Descomentar las 2 insignias post-publicación (**Live Demo** y **CI Tests**) en `README.md` y `README_ES.md`.
