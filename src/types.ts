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
  image_source?: "pdf" | "docx" | "web" | "ai" | null;
  source_url?: string | null;
  source_file: string | null;
  preview_file: string | null;
  source_hash: string | null;
  source_format: string | null;
  scanned_at: string | null;
  ingredient_names: string[];
  has_warnings: boolean;
  favorite?: boolean;
}

export interface RecipeDetail extends Omit<RecipeSummary, "total_minutes" | "ingredient_names" | "has_warnings"> {
  ingredients: IngredientGroup[];
  steps: string[];
  notes: string[];
  handwriting_warnings: string[];
  locked_fields?: string[];
}

export interface RecipeIndex {
  version: number;
  generated_at: string;
  count: number;
  categories: string[];
  genres: string[];
  recipes: RecipeSummary[];
}
