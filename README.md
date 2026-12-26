# Recipebox

A lightweight, self-hosted minimalist digital cookbook PWA and Git-backed Node API running on `nuttybox` (`https://recipebox.nuttynet`), paired with the local PC `/recipe-scanner` skill.

## Architecture
- **Cookbook source of truth:** A private Git repository (`recipebox-data` on `forge.nuttynet`) containing standardized `recipes/*.json`, 1024×1024 `images/*.webp`, `config.json`, and `index.json`.
- **Backend API (`server/`):** Zero-dependency Node 22 HTTP server owning a working checkout of the cookbook repo. Persists Favorites, "To Try" toggles, and recipe edits (`PUT /api/recipes/:id`) across all sessions/devices by committing and pushing directly back to Git.
- **Formatted PDF export:** Every recipe includes a built-in **PDF / Print** recipe card formatter reflecting the live recipe and active serving scale.
- **Scanner skill (`/recipe-scanner`):** Keeps raw original recipe files archived locally in `D:\My Documents\Recipes`, writes standardized JSON + `.webp` into `D:\My Documents\Code\recipebox-data`, rebuilds `index.json`, and pushes to Git.

## Aesthetic
- **Light mode:** Nordic Minimalist (`#F4F4F1` stone, `#FFFFFF` cards, `#5B7065` eucalyptus sage)
- **Dark mode:** Midnight Bistro (`#141210` espresso, `#1E1B18` dark walnut, `#E5A952` warm amber)

## Local Development

```powershell
npm install
npm run dev
```

By default, Vite serves `D:\My Documents\Code\recipebox-data` at `/library/*` and handles `/api/*` locally (override with `RECIPEBOX_LIBRARY_DIR`).

## Production Build

```powershell
npm run build
```

Outputs static assets to `dist/` and the Node 22 API server to `dist-server/server/index.js`.
