import { useCallback, useEffect, useMemo, useState } from "react";
import type { RecipeDetail, RecipeIndex } from "./types";
import { fetchRecipeDetail, fetchRecipeIndex } from "./lib/library";
import { Header } from "./components/Header";
import { FilterBar } from "./components/FilterBar";
import { RecipeCard } from "./components/RecipeCard";
import { RecipeDetailView } from "./components/RecipeDetailView";

function getHashRecipeId(): string | null {
  const hash = window.location.hash;
  if (hash.startsWith("#recipe/")) {
    return decodeURIComponent(hash.slice("#recipe/".length));
  }
  return null;
}

function getInitialTheme(): "light" | "dark" {
  if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
    return "dark";
  }
  return "light";
}

const CATEGORY_ORDER = [
  "Dinner",
  "Breakfast",
  "Lunch",
  "Soup & Salad",
  "Side",
  "Appetizer",
  "Dessert",
  "Baking",
  "Drink",
  "Sauce & Staple"
];

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(getInitialTheme);
  const [indexData, setIndexData] = useState<RecipeIndex | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cacheBust, setCacheBust] = useState<string | undefined>(undefined);

  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeGenre, setActiveGenre] = useState("All");
  const [toTryOnly, setToTryOnly] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(getHashRecipeId);
  const [selectedRecipe, setSelectedRecipe] = useState<RecipeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2600);
  }, []);

  const loadIndex = useCallback(
    async (manual = false) => {
      try {
        if (manual) setRefreshing(true);
        else setLoading(true);
        setError(null);
        const data = await fetchRecipeIndex(manual);
        setIndexData(data);
        if (manual) {
          setCacheBust(String(Date.now()));
          showToast(`Library synced · ${data.count} ${data.count === 1 ? "recipe" : "recipes"}`);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load recipe library");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void loadIndex(false);
  }, [loadIndex]);

  useEffect(() => {
    const onHashChange = () => {
      setSelectedId(getHashRecipeId());
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setSelectedRecipe(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    fetchRecipeDetail(selectedId, Boolean(cacheBust))
      .then((detail) => {
        if (!cancelled) {
          setSelectedRecipe(detail);
          window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to open recipe");
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, cacheBust]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem("recipebox-theme", next);
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const openRecipe = (id: string) => {
    window.location.hash = `recipe/${encodeURIComponent(id)}`;
    setSelectedId(id);
  };

  const goHome = () => {
    if (window.location.hash) {
      window.history.pushState("", document.title, window.location.pathname + window.location.search);
    }
    setSelectedId(null);
  };

  const recipes = indexData?.recipes ?? [];

  const hasToTry = useMemo(
    () => recipes.some((r) => r.tags.includes("To Try")),
    [recipes]
  );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of recipes) {
      counts.set(r.category, (counts.get(r.category) || 0) + 1);
    }
    const ordered = Array.from(counts.keys()).sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return [
      { name: "All", count: recipes.length },
      ...ordered.map((name) => ({ name, count: counts.get(name) || 0 }))
    ];
  }, [recipes]);

  const genresForCategory = useMemo(() => {
    const scoped =
      activeCategory === "All"
        ? recipes
        : recipes.filter((r) => r.category === activeCategory);
    return Array.from(new Set(scoped.map((r) => r.genre))).sort();
  }, [recipes, activeCategory]);

  // Reset genre if it doesn't exist in the newly selected category.
  useEffect(() => {
    if (activeGenre !== "All" && !genresForCategory.includes(activeGenre)) {
      setActiveGenre("All");
    }
  }, [activeGenre, genresForCategory]);

  const filteredRecipes = useMemo(() => {
    const terms = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return recipes.filter((r) => {
      if (activeCategory !== "All" && r.category !== activeCategory) return false;
      if (activeGenre !== "All" && r.genre !== activeGenre) return false;
      if (toTryOnly && !r.tags.includes("To Try")) return false;
      if (terms.length === 0) return true;

      const haystack = [
        r.title,
        r.subtitle,
        r.category,
        r.genre,
        ...r.tags,
        ...r.ingredient_names
      ]
        .join(" ")
        .toLowerCase();

      return terms.every((term) => haystack.includes(term));
    });
  }, [recipes, activeCategory, activeGenre, toTryOnly, query]);

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}>
      <Header
        query={query}
        onQueryChange={setQuery}
        onRefresh={() => void loadIndex(true)}
        refreshing={refreshing}
        theme={theme}
        onToggleTheme={toggleTheme}
        onHomeClick={goHome}
        showSearch={!selectedId}
      />

      {selectedId ? (
        detailLoading || !selectedRecipe ? (
          <div className="mx-auto max-w-5xl px-5 py-20 text-center text-sm" style={{ color: "var(--text-muted)" }}>
            {error ? error : "Loading recipe..."}
          </div>
        ) : (
          <RecipeDetailView recipe={selectedRecipe} onBack={goHome} cacheBust={cacheBust} />
        )
      ) : (
        <main className="pb-20">
          <FilterBar
            categories={categories}
            activeCategory={activeCategory}
            onSelectCategory={setActiveCategory}
            genres={genresForCategory}
            activeGenre={activeGenre}
            onSelectGenre={setActiveGenre}
            toTryOnly={toTryOnly}
            hasToTry={hasToTry}
            onToggleToTry={() => setToTryOnly((v) => !v)}
            totalVisible={filteredRecipes.length}
          />

          <section className="mx-auto max-w-6xl px-5 pt-6 sm:px-8">
            {loading ? (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="animate-pulse border"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)"
                    }}
                  >
                    <div className="aspect-square w-full" style={{ backgroundColor: "var(--surface-subtle)" }} />
                    <div className="space-y-2.5 p-5">
                      <div className="h-3 w-1/3 rounded" style={{ backgroundColor: "var(--surface-subtle)" }} />
                      <div className="h-5 w-3/4 rounded" style={{ backgroundColor: "var(--surface-subtle)" }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div
                className="border p-8 text-center"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)"
                }}
              >
                <p className="text-sm font-medium" style={{ color: "var(--text)" }}>
                  Couldn’t reach your recipe library
                </p>
                <p className="mt-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
                  {error}
                </p>
                <button
                  type="button"
                  onClick={() => void loadIndex(true)}
                  className="mt-4 rounded-full px-4 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-contrast)"
                  }}
                >
                  Try Again
                </button>
              </div>
            ) : filteredRecipes.length === 0 ? (
              <div
                className="border px-6 py-16 text-center"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)"
                }}
              >
                <p className="text-sm font-medium" style={{ color: "var(--text)" }}>
                  No matching recipes
                </p>
                <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                  Try clearing your search or switching category/genre filters.
                </p>
                {(query || activeCategory !== "All" || activeGenre !== "All" || toTryOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setActiveCategory("All");
                      setActiveGenre("All");
                      setToTryOnly(false);
                    }}
                    className="mt-4 rounded-full border px-4 py-1.5 text-xs font-medium"
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--text)"
                    }}
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredRecipes.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    onSelect={openRecipe}
                    cacheBust={cacheBust}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 rounded-full border px-4 py-2 text-xs font-medium shadow-lg"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border-strong)",
            color: "var(--text)"
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
