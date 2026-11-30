---
name: recipe-scanner
description: >-
  Scan D:\My Documents\Recipes for new or modified recipe files (.docx, .doc, .rtf, .txt, .pdf, .heif, .jpg, .png),
  standardize them into Recipebox JSON under _cookbook\recipes\, generate cohesive Nordic Minimalist food photography
  under _cookbook\images\, and rebuild _cookbook\index.json for automatic Syncthing sync to nuttybox. Use whenever
  the user asks to scan recipes, import new recipes, regenerate a recipe photo, or recategorize a recipe.
---

# Recipebox Scanner Skill

Incrementally imports messy, multi-format recipes from `D:\My Documents\Recipes` into the standardized `_cookbook\` library consumed by **Recipebox** (`https://recipes.nuttynet`).

**Source of truth:** `D:\My Documents\Recipes` (NEVER modify, move, or delete original files.)
**Managed output:** `D:\My Documents\Recipes\_cookbook\`

---

## Default Paths & Scripts

All helper scripts live beside this file in `scripts/`:
- `scripts/scan-diff.mjs` — Finds new, modified, and removed files by SHA-256 hash and prints existing categories/genres.
- `scripts/extract-source.ps1` — Extracts readable text (and embedded hyperlink URLs) from `.docx`, `.doc`, `.rtf` and converts `.heif`/`.heic` photos to viewable `.jpg` previews via `ffmpeg`.
- `scripts/extract-media.mjs` — Extracts embedded high-res photos directly from `.pdf` (including HelloFresh recipe PDFs) and `.docx` (`word/media/`).
- `scripts/fetch-recipe-image.mjs` — Attempts to fetch a recipe's hero dish photo from a source website URL via `schema.org/Recipe` JSON-LD or `og:image`.
- `scripts/optimize-image.ps1` — Center-crops and compresses dish photos into crisp 1024x1024 `.webp` files in `_cookbook\images\`.
- `scripts/rebuild-index.mjs` — Validates all `_cookbook\recipes\*.json` files and compiles `_cookbook\index.json`.

---

## Workflow 1: Scan New & Modified Recipes

1. **Run diff check:**
   ```powershell
   node "C:\Users\emily\.gemini\config\skills\recipe-scanner\scripts\scan-diff.mjs"
   ```
   Pass `--limit N` if the user wants a small batch (e.g., testing 5 recipes first).
   Review `new_files`, `modified_files`, `removed_recipes`, and currently used `categories` / `genres`.
   - If `removed_recipes` is non-empty, report them to the user before deleting their `_cookbook` entries.

2. **Extract readable input for each target file:**
   - **`.txt` / `.md` / `.pdf` / `.jpg` / `.png` / `.webp`**: Read directly using `read_file`.
   - **`.docx` / `.doc` / `.rtf` / `.heif` / `.heic`**: Run:
     ```powershell
     powershell -ExecutionPolicy Bypass -File "C:\Users\emily\.gemini\config\skills\recipe-scanner\scripts\extract-source.ps1" -SourcePath "<full-path>" -Slug "<slug>"
     ```
     - For Word/RTF docs, this outputs extracted plain text to stdout (and saves no permanent clutter).
     - For `.heif`/`.heic` photos, this saves a browser-viewable JPEG at `D:\My Documents\Recipes\_cookbook\previews\<slug>.jpg` and prints its path—read that `.jpg` with `read_file` to transcribe the recipe! Also set `"preview_file": "previews/<slug>.jpg"` in the recipe JSON so Recipebox's **View Original** button renders it cleanly in every browser.

3. **Standardize into `_cookbook\recipes\<slug>.json`:**
   - Generate a clean lowercase kebab-case `id` / `<slug>` from the dish title (e.g., `chicken-marsala`).
   - **Folder-based tags (mandatory — apply all matching nested folders):**
     - Every file inside `To Try\` (including `To Try\TikTok\`) MUST include `"To Try"` in `tags` (unless `"tags"` is already listed in `locked_fields`, which means the user removed `"To Try"` after trying it).
     - Every file inside `Hello Fresh\` MUST include `"HelloFresh"` in `tags`.
     - Every file inside `TikTok\` (e.g. `To Try\TikTok\`) MUST include `"TikTok"` in `tags`.
   - **Category & Genre consistency:** Pick ONE `category` from the starter taxonomy (`Breakfast`, `Lunch`, `Dinner`, `Side`, `Soup & Salad`, `Appetizer`, `Dessert`, `Baking`, `Drink`, `Sauce & Staple`) and ONE `genre` (reusing existing genres from `scan-diff.mjs` whenever possible—e.g. `American`, `Italian`, `Mexican`, `Asian`, `Thai`, `Japanese`, `Korean`, `Indian`, `Mediterranean`, `French`, `German`, `Comfort`, `BBQ`, `Bakery`, `Cajun`, `Seasonal`).
   - **Respect `locked_fields`:** If updating an existing recipe JSON, preserve any fields listed in `locked_fields` (or skip if `"all"` is locked).
   - **Handwriting safety:** If transcribing a handwritten card/image and any quantity, unit, or word is smudged or uncertain, add a concise plain-English note to `handwriting_warnings`.
   - Follow this exact JSON shape:
     ```json
     {
       "id": "chicken-marsala",
       "title": "Chicken Marsala",
       "subtitle": "Pan-seared chicken cutlets in a savory mushroom and Marsala wine sauce",
       "category": "Dinner",
       "genre": "Italian",
       "tags": ["Skillet", "Weeknight"],
       "prep_minutes": 15,
       "cook_minutes": 25,
       "servings": { "amount": 4, "unit": "servings" },
       "ingredients": [
         {
           "group": null,
           "items": [
             { "quantity": 1.5, "unit": "lb", "item": "boneless skinless chicken breasts", "notes": "pounded thin" }
           ]
         }
       ],
       "steps": [
         "Season the chicken cutlets with salt and pepper and dredge lightly in flour."
       ],
       "notes": [],
       "handwriting_warnings": [],
       "image": "images/chicken-marsala.webp",
       "image_source": "ai",
       "source_url": null,
       "source_file": "Chicken Marsala.docx",
       "preview_file": null,
       "source_hash": "sha256:...",
       "source_format": "docx",
       "scanned_at": "2026-11-30T05:00:00Z",
       "locked_fields": []
     }
     ```
   - Use numeric values for `quantity` (e.g. `0.5`, `1.5`, `0.25`) whenever scalable, or `null` for non-numeric quantities like `"to taste"` (putting `"to taste"` in `notes`).
   - Use `null` for unknown `prep_minutes`, `cook_minutes`, or `servings.amount` rather than guessing wildly; estimate only if clearly implied by the steps.

4. **Acquire the dish photo (strict 3-tier priority):**
   Always follow this exact order before falling back to AI image generation:

   - **Tier 1 — Embedded photo in the PDF or DOCX (e.g., HelloFresh PDFs, recipe printouts):**
     Run:
     ```powershell
     node "C:\Users\emily\.gemini\config\skills\recipe-scanner\scripts\extract-media.mjs" "<full-path>" "<scratch-dir>"
     ```
     - If standalone dish images are returned (`full_page_scan: false`), inspect the top candidate(s) with `read_file` to verify it is the finished dish photo (not a logo or QR code).
     - If `full_page_scan: true` (such as Ricoh-scanned **HelloFresh** cards in `Hello Fresh\`), Page 1 (`pdf-img-01.jpg`) is a full-bleed scanned card containing a large hero dish photo (typically rotated 90° CCW). Inspect Page 1, note its orientation and plate bounding box, and pass `-Rotate 90` (or `0`/`180`/`270` as needed) plus `-Crop "w:h:x:y"` to `optimize-image.ps1` so ONLY the clean plated dish photo is cropped (zero borders, zero text, zero HelloFresh logo). Always inspect the resulting `.webp` with `read_file` to verify a clean crop!
     - Set `"image_source": "pdf"` (or `"docx"`). Tag recipes from `Hello Fresh\` with `"HelloFresh"`.

   - **Tier 2 — Source website URL inside the recipe:**
     If Tier 1 found no usable finished-dish photo AND the recipe text or document hyperlinks include a source recipe URL (save it in `"source_url"`), run:
     ```powershell
     node "C:\Users\emily\.gemini\config\skills\recipe-scanner\scripts\fetch-recipe-image.mjs" "<source-url>" "<scratch-dir>\<slug>"
     ```
     If `ok: true`, inspect the downloaded image with `read_file` to confirm it is an appetizing dish photo (not a site logo or block page). If good, pass it to `optimize-image.ps1` and set `"image_source": "web"`.

   - **Tier 3 — AI food photography fallback:**
     Only when neither Tier 1 nor Tier 2 yields a usable dish photo, read `image_style_prompt` from `D:\My Documents\Recipes\_cookbook\config.json` and invoke `image-generator` (in parallel for batches of up to 5 recipes!) combining the recipe's `title`, key visible ingredients/garnishes, and `image_style_prompt`. Always request **1:1 square aspect ratio**, **dead-center symmetrical framing with the whole plate centered cleanly inside the frame (no cropped edges or background windows)**, and **no text/watermarks**. Set `"image_source": "ai"`. Inspect the result and regenerate if the dish is noticeably off-center.

   - **Optimize the chosen image to WebP:**
     ```powershell
     powershell -ExecutionPolicy Bypass -File "C:\Users\emily\.gemini\config\skills\recipe-scanner\scripts\optimize-image.ps1" -InputPath "<chosen-image>" -Slug "<slug>"
     ```
     This writes `D:\My Documents\Recipes\_cookbook\images\<slug>.webp`.

5. **Rebuild `index.json`:**
   ```powershell
   node "C:\Users\emily\.gemini\config\skills\recipe-scanner\scripts\rebuild-index.mjs"
   ```

6. **Report results concisely:**
   - List imported/updated recipes (title → category / genre) and highlight any `handwriting_warnings` or skipped files.

---

## Workflow 2: Targeted Edits & Regeneration

- **Regenerate photo:** Re-run `image-generator` + `optimize-image.ps1` for the requested recipe slug, bump `scanned_at` or `image_version` in its JSON, and run `rebuild-index.mjs`.
- **Recategorize / Edit recipe:** Update the recipe's JSON file, add edited keys (e.g., `"category"`, `"genre"`) to `locked_fields`, and run `rebuild-index.mjs`.
- **Clean up removed originals:** Only remove `_cookbook\recipes\<slug>.json` and its image/preview after confirming with the user, then run `rebuild-index.mjs`.
