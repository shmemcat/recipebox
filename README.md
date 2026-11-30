# Recipebox

A lightweight, self-hosted minimalist digital cookbook PWA designed to run as static files on `nuttybox` (`https://recipes.nuttynet`), paired with a local PC AI scanner skill (`recipe-scanner`) that standardizes recipes of any format and syncs them automatically via Syncthing.

## Aesthetic
- **Light mode:** Nordic Minimalist (`#F4F4F1` stone, `#FFFFFF` cards, `#5B7065` eucalyptus sage)
- **Dark mode:** Midnight Bistro (`#141210` espresso, `#1E1B18` dark walnut, `#E5A952` warm amber)

## Local Development

```powershell
npm install
npm run dev
```

By default, Vite serves `D:\My Documents\Recipes` read-only at `/library/*` (override with `RECIPES_DIR`).

## Production Build

```powershell
npm run build
```

Outputs static assets to `dist/` ready for Caddy on `nuttybox`, serving `/library/*` from the read-only NFS mount of `/nas/unshared/emily/Documents/Recipes`.

## Scanning New Recipes

Drop new recipe files (`.docx`, `.doc`, `.rtf`, `.txt`, `.pdf`, `.heif`, `.jpg`, `.png`) into `D:\My Documents\Recipes` and ask your AI assistant on your PC to **scan my recipes** (powered by `skill/recipe-scanner/`, installed globally at `C:\Users\emily\.gemini\config\skills\recipe-scanner\`).
