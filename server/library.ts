import fs from "node:fs";
import path from "node:path";

export interface ServingsInfo {
  amount: number | null;
  unit: string | null;
}

export interface IngredientItem {
  quantity: number | null;
  unit: string | null;
  item: string;
  notes: string | null;
}

export interface IngredientGroup {
  group: string | null;
  items: IngredientItem[];
}

export interface RecipeSummary {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  genre: string;
  tags: string[];
  prep_minutes: number | null;
  cook_minutes: number | null;
  total_minutes: number | null;
  servings: ServingsInfo | null;
  image: string | null;
  image_source?: "pdf" | "docx" | "web" | "ai" | "pending" | null;
  source_url?: string | null;
  source_file: string | null;
  preview_file: string | null;
  source_hash: string | null;
  source_format: string | null;
  scanned_at: string | null;
  ingredient_names: string[];
  has_warnings: boolean;
  favorite: boolean;
}

export interface RecipeDetail extends Omit<RecipeSummary, "total_minutes" | "ingredient_names" | "has_warnings"> {
  ingredients: IngredientGroup[];
  steps: string[];
  notes: string[];
  handwriting_warnings: string[];
  locked_fields?: string[];
  updated_at?: string;
}

export interface RecipeIndex {
  version: number;
  generated_at: string;
  count: number;
  categories: string[];
  genres: string[];
  recipes: RecipeSummary[];
}

export interface RecipeStateSnapshot {
  generated_at: string;
  count: number;
  favorites: Record<string, boolean>;
  to_try: Record<string, boolean>;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(slug: string): boolean {
  return SLUG_RE.test(slug) && slug.length <= 160;
}

export function atomicWriteJson(filePath: string, payload: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  fs.renameSync(tmpPath, filePath);
}

function collectIngredientNames(ingredients: unknown): string[] {
  if (!Array.isArray(ingredients)) return [];
  const names: string[] = [];
  for (const group of ingredients) {
    if (!group || typeof group !== "object" || !Array.isArray((group as IngredientGroup).items)) continue;
    for (const item of (group as IngredientGroup).items) {
      if (item && typeof item.item === "string" && item.item.trim()) {
        names.push(item.item.trim());
      }
    }
  }
  return Array.from(new Set(names));
}

export function toRecipeSummary(data: RecipeDetail): RecipeSummary {
  const prep = typeof data.prep_minutes === "number" && Number.isFinite(data.prep_minutes) ? data.prep_minutes : null;
  const cook = typeof data.cook_minutes === "number" && Number.isFinite(data.cook_minutes) ? data.cook_minutes : null;
  const total = prep !== null || cook !== null ? (prep || 0) + (cook || 0) : null;

  return {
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
    image_source: data.image_source ?? null,
    source_url: data.source_url ?? null,
    source_file: data.source_file ?? null,
    preview_file: data.preview_file ?? null,
    source_hash: data.source_hash ?? null,
    source_format: data.source_format ?? null,
    scanned_at: data.scanned_at ?? null,
    ingredient_names: collectIngredientNames(data.ingredients),
    has_warnings: Array.isArray(data.handwriting_warnings) && data.handwriting_warnings.length > 0,
    favorite: Boolean(data.favorite)
  };
}

export class CookbookStore {
  readonly libraryDir: string;
  readonly recipesDir: string;
  readonly indexPath: string;

  constructor(libraryDir: string) {
    this.libraryDir = path.resolve(libraryDir);
    this.recipesDir = path.join(this.libraryDir, "recipes");
    this.indexPath = path.join(this.libraryDir, "index.json");
  }

  recipePath(slug: string): string {
    if (!isValidSlug(slug)) {
      throw new Error("Invalid recipe id");
    }
    const resolved = path.resolve(this.recipesDir, `${slug}.json`);
    if (!resolved.startsWith(this.recipesDir + path.sep)) {
      throw new Error("Invalid recipe path");
    }
    return resolved;
  }

  readIndex(): RecipeIndex {
    if (!fs.existsSync(this.indexPath)) {
      return this.rebuildIndex();
    }
    return JSON.parse(fs.readFileSync(this.indexPath, "utf8")) as RecipeIndex;
  }

  readRecipe(slug: string): RecipeDetail | null {
    const filePath = this.recipePath(slug);
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as RecipeDetail;
  }

  getState(): RecipeStateSnapshot {
    const index = this.readIndex();
    const favorites: Record<string, boolean> = {};
    const to_try: Record<string, boolean> = {};

    for (const r of index.recipes) {
      if (r.favorite) favorites[r.id] = true;
      if (Array.isArray(r.tags) && r.tags.includes("To Try")) {
        to_try[r.id] = true;
      }
    }

    return {
      generated_at: index.generated_at,
      count: index.count,
      favorites,
      to_try
    };
  }

  rebuildIndex(): RecipeIndex {
    fs.mkdirSync(this.recipesDir, { recursive: true });
    const entries: RecipeSummary[] = [];
    const categories = new Set<string>();
    const genres = new Set<string>();

    for (const file of fs.readdirSync(this.recipesDir).sort()) {
      if (!file.endsWith(".json")) continue;
      const fullPath = path.join(this.recipesDir, file);
      try {
        const data = JSON.parse(fs.readFileSync(fullPath, "utf8")) as RecipeDetail;
        if (!data.id || !data.title || !data.category || !data.genre) continue;
        categories.add(data.category);
        genres.add(data.genre);
        entries.push(toRecipeSummary(data));
      } catch {
        // Ignore unreadable recipe file during index rebuild.
      }
    }

    entries.sort((a, b) => a.title.localeCompare(b.title));

    const payload: RecipeIndex = {
      version: 1,
      generated_at: new Date().toISOString(),
      count: entries.length,
      categories: Array.from(categories).sort(),
      genres: Array.from(genres).sort(),
      recipes: entries
    };

    atomicWriteJson(this.indexPath, payload);
    return payload;
  }

  private upsertIndexEntry(recipe: RecipeDetail): void {
    if (!fs.existsSync(this.indexPath)) {
      this.rebuildIndex();
      return;
    }

    const index = this.readIndex();
    const summary = toRecipeSummary(recipe);
    const existingIdx = index.recipes.findIndex((r) => r.id === recipe.id);
    if (existingIdx >= 0) {
      index.recipes[existingIdx] = summary;
    } else {
      index.recipes.push(summary);
    }

    index.recipes.sort((a, b) => a.title.localeCompare(b.title));
    index.count = index.recipes.length;
    index.categories = Array.from(new Set(index.recipes.map((r) => r.category))).sort();
    index.genres = Array.from(new Set(index.recipes.map((r) => r.genre))).sort();
    index.generated_at = new Date().toISOString();

    atomicWriteJson(this.indexPath, index);
  }

  setFavorite(slug: string, favorite: boolean): { id: string; favorite: boolean; changed: boolean } {
    const recipe = this.readRecipe(slug);
    if (!recipe) {
      throw new NotFoundError(`Recipe not found: ${slug}`);
    }
    const prev = Boolean(recipe.favorite);
    recipe.favorite = favorite;
    const locked = new Set(Array.isArray(recipe.locked_fields) ? recipe.locked_fields : []);
    locked.add("favorite");
    recipe.locked_fields = Array.from(locked);

    atomicWriteJson(this.recipePath(slug), recipe);
    this.upsertIndexEntry(recipe);
    return { id: slug, favorite, changed: prev !== favorite };
  }

  setToTry(slug: string, active: boolean): { id: string; tags: string[]; changed: boolean } {
    const recipe = this.readRecipe(slug);
    if (!recipe) {
      throw new NotFoundError(`Recipe not found: ${slug}`);
    }
    const currentTags = Array.isArray(recipe.tags) ? recipe.tags : [];
    const hadToTry = currentTags.includes("To Try");
    const nextTags = active
      ? Array.from(new Set(["To Try", ...currentTags]))
      : currentTags.filter((t) => t !== "To Try");

    recipe.tags = nextTags;
    const locked = new Set(Array.isArray(recipe.locked_fields) ? recipe.locked_fields : []);
    locked.add("tags");
    recipe.locked_fields = Array.from(locked);

    atomicWriteJson(this.recipePath(slug), recipe);
    this.upsertIndexEntry(recipe);
    return { id: slug, tags: nextTags, changed: hadToTry !== active };
  }

  updateRecipe(slug: string, patch: Record<string, unknown>): RecipeDetail {
    const recipe = this.readRecipe(slug);
    if (!recipe) {
      throw new NotFoundError(`Recipe not found: ${slug}`);
    }

    const locked = new Set(Array.isArray(recipe.locked_fields) ? recipe.locked_fields : []);
    const next: RecipeDetail = { ...recipe };

    if (typeof patch.title === "string") {
      const trimmed = patch.title.trim();
      if (!trimmed) throw new ValidationError("Title cannot be empty");
      next.title = trimmed;
      locked.add("title");
    }
    if (typeof patch.subtitle === "string") {
      next.subtitle = patch.subtitle.trim();
      locked.add("subtitle");
    }
    if (typeof patch.category === "string") {
      const trimmed = patch.category.trim();
      if (!trimmed) throw new ValidationError("Category cannot be empty");
      next.category = trimmed;
      locked.add("category");
    }
    if (typeof patch.genre === "string") {
      const trimmed = patch.genre.trim();
      if (!trimmed) throw new ValidationError("Genre cannot be empty");
      next.genre = trimmed;
      locked.add("genre");
    }
    if (Array.isArray(patch.tags)) {
      next.tags = Array.from(
        new Set(patch.tags.filter((t): t is string => typeof t === "string").map((t) => t.trim()).filter(Boolean))
      );
      locked.add("tags");
    }
    if (patch.prep_minutes === null || (typeof patch.prep_minutes === "number" && Number.isFinite(patch.prep_minutes))) {
      next.prep_minutes = patch.prep_minutes === null ? null : Math.max(0, Math.round(patch.prep_minutes));
      locked.add("prep_minutes");
    }
    if (patch.cook_minutes === null || (typeof patch.cook_minutes === "number" && Number.isFinite(patch.cook_minutes))) {
      next.cook_minutes = patch.cook_minutes === null ? null : Math.max(0, Math.round(patch.cook_minutes));
      locked.add("cook_minutes");
    }
    if (patch.servings === null || (typeof patch.servings === "object" && patch.servings !== null)) {
      if (patch.servings === null) {
        next.servings = null;
      } else {
        const s = patch.servings as Record<string, unknown>;
        next.servings = {
          amount: typeof s.amount === "number" && Number.isFinite(s.amount) ? s.amount : null,
          unit: typeof s.unit === "string" && s.unit.trim() ? s.unit.trim() : null
        };
      }
      locked.add("servings");
    }
    if (Array.isArray(patch.ingredients)) {
      next.ingredients = patch.ingredients.map((g) => {
        if (!g || typeof g !== "object") throw new ValidationError("Invalid ingredient group");
        const groupObj = g as Record<string, unknown>;
        const items = Array.isArray(groupObj.items) ? groupObj.items : [];
        return {
          group: typeof groupObj.group === "string" && groupObj.group.trim() ? groupObj.group.trim() : null,
          items: items.map((item) => {
            if (!item || typeof item !== "object") throw new ValidationError("Invalid ingredient item");
            const i = item as Record<string, unknown>;
            const name = typeof i.item === "string" ? i.item.trim() : "";
            if (!name) throw new ValidationError("Ingredient item name cannot be empty");
            return {
              quantity: typeof i.quantity === "number" && Number.isFinite(i.quantity) ? i.quantity : null,
              unit: typeof i.unit === "string" && i.unit.trim() ? i.unit.trim() : null,
              item: name,
              notes: typeof i.notes === "string" && i.notes.trim() ? i.notes.trim() : null
            };
          })
        };
      });
      locked.add("ingredients");
    }
    if (Array.isArray(patch.steps)) {
      next.steps = patch.steps
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.trim())
        .filter(Boolean);
      locked.add("steps");
    }
    if (Array.isArray(patch.notes)) {
      next.notes = patch.notes
        .filter((n): n is string => typeof n === "string")
        .map((n) => n.trim())
        .filter(Boolean);
      locked.add("notes");
    }
    if (Array.isArray(patch.handwriting_warnings)) {
      next.handwriting_warnings = patch.handwriting_warnings
        .filter((w): w is string => typeof w === "string")
        .map((w) => w.trim())
        .filter(Boolean);
      locked.add("handwriting_warnings");
    }
    if (patch.source_url === null || typeof patch.source_url === "string") {
      const trimmed = typeof patch.source_url === "string" ? patch.source_url.trim() : "";
      next.source_url = trimmed || null;
      locked.add("source_url");
    }
    if (typeof patch.favorite === "boolean") {
      next.favorite = patch.favorite;
      locked.add("favorite");
    }

    next.locked_fields = Array.from(locked);
    next.updated_at = new Date().toISOString();

    atomicWriteJson(this.recipePath(slug), next);
    this.upsertIndexEntry(next);
    return next;
  }
}

export class NotFoundError extends Error {
  readonly status = 404;
}

export class ValidationError extends Error {
  readonly status = 400;
}
