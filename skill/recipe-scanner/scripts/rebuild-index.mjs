import fs from "node:fs";
import path from "node:path";

const DEFAULT_ROOT = "D:\\My Documents\\Recipes";

function parseArgs(argv) {
  let root = DEFAULT_ROOT;
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--root" && argv[i + 1]) root = argv[++i];
  }
  return { root };
}

function collectIngredientNames(ingredients) {
  if (!Array.isArray(ingredients)) return [];
  const names = [];
  for (const group of ingredients) {
    if (!group || !Array.isArray(group.items)) continue;
    for (const item of group.items) {
      if (item && typeof item.item === "string" && item.item.trim()) {
        names.push(item.item.trim());
      }
    }
  }
  return Array.from(new Set(names));
}

function main() {
  const { root } = parseArgs(process.argv);
  const cookbookDir = path.join(root, "_cookbook");
  const recipesDir = path.join(cookbookDir, "recipes");

  if (!fs.existsSync(recipesDir)) {
    console.error(`Recipes directory not found: ${recipesDir}`);
    process.exit(1);
  }

  const entries = [];
  const errors = [];
  const categories = new Set();
  const genres = new Set();

  for (const file of fs.readdirSync(recipesDir).sort()) {
    if (!file.endsWith(".json")) continue;
    const fullPath = path.join(recipesDir, file);
    try {
      const data = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      if (!data.id || !data.title || !data.category || !data.genre) {
        errors.push(`${file}: missing required field (id, title, category, or genre)`);
        continue;
      }

      const prep = typeof data.prep_minutes === "number" ? data.prep_minutes : null;
      const cook = typeof data.cook_minutes === "number" ? data.cook_minutes : null;
      const total = prep !== null || cook !== null ? (prep || 0) + (cook || 0) : null;

      categories.add(data.category);
      genres.add(data.genre);

      entries.push({
        id: data.id,
        title: data.title,
        subtitle: data.subtitle || "",
        category: data.category,
        genre: data.genre,
        tags: Array.isArray(data.tags) ? data.tags : [],
        prep_minutes: prep,
        cook_minutes: cook,
        total_minutes: total,
        servings: data.servings || null,
        image: data.image || null,
        image_source: data.image_source || null,
        source_url: data.source_url || null,
        source_file: data.source_file || null,
        preview_file: data.preview_file || null,
        source_hash: data.source_hash || null,
        source_format: data.source_format || null,
        scanned_at: data.scanned_at || null,
        ingredient_names: collectIngredientNames(data.ingredients),
        has_warnings: Array.isArray(data.handwriting_warnings) && data.handwriting_warnings.length > 0,
        favorite: Boolean(data.favorite)
      });
    } catch (err) {
      errors.push(`${file}: ${err.message}`);
    }
  }

  entries.sort((a, b) => a.title.localeCompare(b.title));

  const indexPayload = {
    version: 1,
    generated_at: new Date().toISOString(),
    count: entries.length,
    categories: Array.from(categories).sort(),
    genres: Array.from(genres).sort(),
    recipes: entries
  };

  const indexPath = path.join(cookbookDir, "index.json");
  fs.writeFileSync(indexPath, JSON.stringify(indexPayload, null, 2) + "\n", "utf8");

  console.log(
    JSON.stringify(
      {
        index_path: indexPath,
        count: entries.length,
        categories: indexPayload.categories,
        genres: indexPayload.genres,
        errors
      },
      null,
      2
    )
  );

  if (errors.length > 0) process.exit(1);
}

main();
