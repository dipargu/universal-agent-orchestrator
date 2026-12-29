# Guía de publicación estática en GitHub Pages (`/universal-agent-orchestrator/`)

Este documento reúne la verificación y los pasos necesarios para publicar la **Edición Web Pública** de UAO (`demo/`) en GitHub Pages sin backend, sin claves API y a coste adicional de 0 €. **No activa GitHub Pages ni cambia la visibilidad del repositorio automáticamente.**

## 1. Artefactos estáticos generados (`demo/`)

La Edición Web Pública se compone únicamente de tres archivos estáticos deterministas con finales de línea LF:

- `demo/index.html` — referencias estrictamente relativas (`./dashboard.css`, `./demo-bundle.js`), sin recursos externos ni scripts remotos.
- `demo/dashboard.css` — hoja de estilos completa de UAO con tipografía del sistema.
- `demo/demo-bundle.js` — bundle IIFE que ejecuta el núcleo real de UAO (`dist/core/` con `platform.browser.js` + `dist/browser/` + `dashboard/src/`), validado en compilación contra módulos `node:*`, `CoreDataSource`, `/api/state`, `AcpProvider`, `AntigravityWslSmokeProvider`, `child_process`, `Buffer.byteLength` e `innerHTML`.

## 2. Regeneración reproducible antes de publicar

Ejecutar siempre en este orden antes de confirmar la publicación:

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

Comprobar que `node dashboard/scripts/build-demo.mjs` ejecutado dos veces consecutivas produce archivos byte a byte idénticos (determinismo) y que no aparecen errores en consola ni peticiones externas bajo `/universal-agent-orchestrator/`.

## 3. Opciones recomendadas de despliegue en GitHub Pages (pendiente de autorización)

### Opción A — Flujo de GitHub Actions desde `demo/` (recomendada)

Evita duplicar archivos en `docs/` o en una rama `gh-pages`. Cuando el propietario decida publicar, puede añadir `.github/workflows/pages.yml` con permisos mínimos (`pages: write`, `id-token: write`, `contents: read`):

```yaml
name: Deploy Public Web Edition to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: node dashboard/scripts/build-demo.mjs
      - run: git diff --exit-code -- demo/
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: demo
      - id: deployment
        uses: actions/deploy-pages@v4
```

En **Settings → Pages → Build and deployment → Source**, seleccionar **GitHub Actions**. GitHub publicará automáticamente `demo/` en:

`https://<usuario>.github.io/universal-agent-orchestrator/`

### Opción B — Rama `gh-pages` manual

Publicar únicamente el contenido de `demo/` en una rama dedicada `gh-pages` y configurar **Settings → Pages → Deploy from a branch → `gh-pages` / `(root)`**.

## 4. Lista de comprobación previa a UAO 1.0.0

1. Confirmar y aplicar licencia open source (`LICENSE` + `package.json`: `"license"`, `"private"`, `"version": "1.0.0"`, cerrando `ADR-007`).
2. Confirmar decisión del propietario sobre los metadatos de correo en el historial Git existente.
3. Revisar que todos los cambios estén en `main` con `build`, `typecheck`, pruebas automatizadas y `browser-integrity.mjs` en verde.
4. Cambiar visibilidad del repositorio a público y habilitar GitHub Pages.
5. Verificar en la URL publicada `https://dipargu.github.io/universal-agent-orchestrator/` carga de `index.html`, `dashboard.css`, `demo-bundle.js`, cero errores de consola, escritorio y móvil, y persistencia local (`Workspace · Saved` sobre HTTPS).
