import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RecipeDetail, RecipeIndex, RecipeSummary } from "./types";
import {
  cookbookAssetUrl,
  fetchRecipeDetail,
  fetchRecipeIndex,
  fetchServerState,
  saveFavorite,
  saveToTry,
  triggerServerSync
} from "./lib/library";
import { Header } from "./components/Header";
import { FilterBar, type TagFilterState } from "./components/FilterBar";
import { RecipeCard } from "./components/RecipeCard";
import { RecipeDetailView } from "./components/RecipeDetailView";
import { RecipeEditorView } from "./components/RecipeEditorView";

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

function applyToTryFlag(tags: string[], active: boolean): string[] {
  return active ? Array.from(new Set(["To Try", ...tags])) : tags.filter((t) => t !== "To Try");
}

function detailToSummary(detail: RecipeDetail): RecipeSummary {
  const prep = typeof detail.prep_minutes === "number" ? detail.prep_minutes : null;
  const cook = typeof detail.cook_minutes === "number" ? detail.cook_minutes : null;
  const total = prep !== null || cook !== null ? (prep || 0) + (cook || 0) : null;
  const ingredientNames = Array.from(
    new Set(
      detail.ingredients
        .flatMap((g) => g.items.map((item) => item.item.trim()))
        .filter(Boolean)
    )
  );
  return {
    id: detail.id,
    title: detail.title,
    subtitle: detail.subtitle || "",
    category: detail.category,
    genre: detail.genre,
    tags: detail.tags,
    prep_minutes: prep,
    cook_minutes: cook,
    total_minutes: total,
    servings: detail.servings,
    image: detail.image,
    image_source: detail.image_source,
    source_url: detail.source_url,
    source_file: detail.source_file,
    preview_file: detail.preview_file,
    source_hash: detail.source_hash,
    source_format: detail.source_format,
    scanned_at: detail.scanned_at,
    ingredient_names: ingredientNames,
    has_warnings: detail.handwriting_warnings.length > 0,
    favorite: Boolean(detail.favorite)
  };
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

const FEATURED_TAGS = ["HelloFresh", "TikTok", "Freezer Meals", "To Try"];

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
  const [tagFilters, setTagFilters] = useState<Record<string, TagFilterState>>({});
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [recentlyRemovedToTry, setRecentlyRemovedToTry] = useState<Record<string, boolean>>({});

  const [selectedId, setSelectedId] = useState<string | null>(getHashRecipeId);
  const [selectedRecipe, setSelectedRecipe] = useState<RecipeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [startingEdit, setStartingEdit] = useState(false);

  const listScrollYRef = useRef(0);
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;
  const prevSelectedIdRef = useRef<string | null>(selectedId);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2800);
  }, []);

  const handleToggleFavorite = useCallback(
    async (id: string, title: string, currentFavorite?: boolean) => {
      const prevFav = Boolean(currentFavorite);
      const nextFav = !prevFav;

      setIndexData((prev) =>
        prev
          ? {
              ...prev,
              recipes: prev.recipes.map((r) => (r.id === id ? { ...r, favorite: nextFav } : r))
            }
          : prev
      );
      setSelectedRecipe((prev) => (prev && prev.id === id ? { ...prev, favorite: nextFav } : prev));
      showToast(nextFav ? `Saved ${title} to Favorites` : `Removed ${title} from Favorites`);

      try {
        await saveFavorite(id, nextFav);
      } catch {
        setIndexData((prev) =>
          prev
            ? {
                ...prev,
                recipes: prev.recipes.map((r) => (r.id === id ? { ...r, favorite: prevFav } : r))
              }
            : prev
        );
        setSelectedRecipe((prev) => (prev && prev.id === id ? { ...prev, favorite: prevFav } : prev));
        showToast("Couldn’t save favorite — check connection");
      }
    },
    [showToast]
  );

  const cycleTagFilter = useCallback((tag: string) => {
    setTagFilters((prev) => {
      const current = prev[tag];
      const next = { ...prev };
      if (!current) {
        next[tag] = "include";
      } else if (current === "include") {
        next[tag] = "exclude";
      } else {
        delete next[tag];
      }
      return next;
    });
  }, []);

  const handleToggleToTry = useCallback(
    async (id: string, title: string, active: boolean) => {
      let prevIndexTags: string[] | null = null;
      let prevDetailTags: string[] | null = null;

      setIndexData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          recipes: prev.recipes.map((r) => {
            if (r.id !== id) return r;
            prevIndexTags = r.tags;
            return { ...r, tags: applyToTryFlag(r.tags, active) };
          })
        };
      });
      setSelectedRecipe((prev) => {
        if (!prev || prev.id !== id) return prev;
        prevDetailTags = prev.tags;
        return { ...prev, tags: applyToTryFlag(prev.tags, active) };
      });
      setRecentlyRemovedToTry((prev) => ({ ...prev, [id]: !active }));
      showToast(active ? `Restored "To Try" on ${title}` : `Removed "To Try" from ${title}`);

      try {
        const data = await saveToTry(id, active);
        if (Array.isArray(data.tags)) {
          setIndexData((prev) =>
            prev
              ? {
                  ...prev,
                  recipes: prev.recipes.map((r) => (r.id === id ? { ...r, tags: data.tags } : r))
                }
              : prev
          );
          setSelectedRecipe((prev) => (prev && prev.id === id ? { ...prev, tags: data.tags } : prev));
        }
      } catch {
        if (prevIndexTags) {
          const rollbackTags = prevIndexTags;
          setIndexData((prev) =>
            prev
              ? {
                  ...prev,
                  recipes: prev.recipes.map((r) => (r.id === id ? { ...r, tags: rollbackTags } : r))
                }
              : prev
          );
        }
        if (prevDetailTags) {
          const rollbackTags = prevDetailTags;
          setSelectedRecipe((prev) => (prev && prev.id === id ? { ...prev, tags: rollbackTags } : prev));
        }
        setRecentlyRemovedToTry((prev) => ({ ...prev, [id]: active }));
        showToast("Couldn’t save change — check connection");
      }
    },
    [showToast]
  );

  const syncServerStateIntoView = useCallback(async () => {
    const state = await fetchServerState();
    if (!state) return;
    setIndexData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        recipes: prev.recipes.map((r) => ({
          ...r,
          favorite: Boolean(state.favorites[r.id]),
          tags: applyToTryFlag(r.tags, Boolean(state.to_try[r.id]))
        }))
      };
    });
    setSelectedRecipe((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        favorite: Boolean(state.favorites[prev.id]),
        tags: applyToTryFlag(prev.tags, Boolean(state.to_try[prev.id]))
      };
    });
  }, []);

  const loadIndex = useCallback(
    async (manual = false) => {
      try {
        if (manual) setRefreshing(true);
        else setLoading(true);
        setError(null);
        if (manual) {
          await triggerServerSync();
        }
        const [data, state] = await Promise.all([fetchRecipeIndex(manual), fetchServerState()]);
        const merged: RecipeIndex = state
          ? {
              ...data,
              recipes: data.recipes.map((r) => ({
                ...r,
                favorite: Boolean(state.favorites[r.id]),
                tags: applyToTryFlag(r.tags, Boolean(state.to_try[r.id]))
              }))
            }
          : data;
        setIndexData(merged);
        if (manual) {
          setCacheBust(String(Date.now()));
          showToast(`Library synced · ${merged.count} ${merged.count === 1 ? "recipe" : "recipes"}`);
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
    const onVisible = () => {
      if (document.visibilityState === "visible" && !isEditing) {
        void syncServerStateIntoView();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [syncServerStateIntoView, isEditing]);

  useEffect(() => {
    if (!("scrollRestoration" in window.history)) return;
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      const nextId = getHashRecipeId();
      if (nextId === selectedIdRef.current) return;
      if (!selectedIdRef.current && nextId) {
        listScrollYRef.current = window.scrollY;
      }
      selectedIdRef.current = nextId;
      setSelectedId(nextId);
    };
    window.addEventListener("popstate", syncFromLocation);
    window.addEventListener("hashchange", syncFromLocation);
    return () => {
      window.removeEventListener("popstate", syncFromLocation);
      window.removeEventListener("hashchange", syncFromLocation);
    };
  }, []);

  useLayoutEffect(() => {
    const prevId = prevSelectedIdRef.current;
    prevSelectedIdRef.current = selectedId;

    if (selectedId && selectedId !== prevId) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    } else if (!selectedId && prevId) {
      window.scrollTo({ top: listScrollYRef.current, left: 0, behavior: "instant" as ScrollBehavior });
    }
  }, [selectedId]);

  useEffect(() => {
    setIsEditing(false);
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
    if (!selectedIdRef.current) {
      listScrollYRef.current = window.scrollY;
    }
    selectedIdRef.current = id;
    window.history.pushState({ fromList: true }, "", `#recipe/${encodeURIComponent(id)}`);
    setSelectedId(id);
  };

  const goHome = () => {
    if (!selectedIdRef.current) return;
    setIsEditing(false);
    if (window.history.state?.fromList) {
      window.history.back();
      return;
    }
    if (window.location.hash) {
      window.history.pushState(null, "", window.location.pathname + window.location.search);
    }
    selectedIdRef.current = null;
    setSelectedId(null);
  };

  const handleStartEdit = useCallback(async () => {
    if (!selectedRecipe) return;
    setStartingEdit(true);
    try {
      const fresh = await fetchRecipeDetail(selectedRecipe.id, true);
      setSelectedRecipe(fresh);
      setIsEditing(true);
    } catch {
      // Fallback to already-loaded recipe if network hiccups briefly.
      setIsEditing(true);
    } finally {
      setStartingEdit(false);
    }
  }, [selectedRecipe]);

  const handleRecipeSaved = useCallback((updated: RecipeDetail) => {
    setSelectedRecipe(updated);
    const summary = detailToSummary(updated);
    setIndexData((prev) => {
      if (!prev) return prev;
      const nextRecipes = prev.recipes
        .map((r) => (r.id === updated.id ? summary : r))
        .sort((a, b) => a.title.localeCompare(b.title));
      return {
        ...prev,
        generated_at: new Date().toISOString(),
        categories: Array.from(new Set(nextRecipes.map((r) => r.category))).sort(),
        genres: Array.from(new Set(nextRecipes.map((r) => r.genre))).sort(),
        recipes: nextRecipes
      };
    });
  }, []);

  const recipes = indexData?.recipes ?? [];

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

  // Featured tags (HelloFresh, TikTok, Freezer Meals, To Try) + top shared tags.
  const availableTags = useMemo(() => {
    const scoped =
      activeCategory === "All"
        ? recipes
        : recipes.filter((r) => r.category === activeCategory);

    const counts = new Map<string, number>();
    for (const r of scoped) {
      for (const tag of r.tags) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }

    const result: Array<{ name: string; count: number }> = [];
    for (const featured of FEATURED_TAGS) {
      const count = counts.get(featured) || 0;
      if (count > 0 || tagFilters[featured]) {
        result.push({ name: featured, count });
      }
    }

    const extra = Array.from(counts.entries())
      .filter(([name, count]) => !FEATURED_TAGS.includes(name) && count >= 3)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));

    return [...result, ...extra];
  }, [recipes, activeCategory, tagFilters]);

  useEffect(() => {
    if (activeGenre !== "All" && !genresForCategory.includes(activeGenre)) {
      setActiveGenre("All");
    }
  }, [activeGenre, genresForCategory]);

  const favoritesCount = useMemo(() => recipes.filter((r) => Boolean(r.favorite)).length, [recipes]);

  const filteredRecipes = useMemo(() => {
    const terms = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const includedTags = Object.entries(tagFilters)
      .filter(([, mode]) => mode === "include")
      .map(([tag]) => tag);
    const excludedTags = Object.entries(tagFilters)
      .filter(([, mode]) => mode === "exclude")
      .map(([tag]) => tag);

    return recipes.filter((r) => {
      if (favoritesOnly && !r.favorite) return false;
      if (activeCategory !== "All" && r.category !== activeCategory) return false;
      if (activeGenre !== "All" && r.genre !== activeGenre) return false;
      if (includedTags.length > 0 && !includedTags.every((t) => r.tags.includes(t))) {
        return false;
      }
      if (excludedTags.length > 0 && excludedTags.some((t) => r.tags.includes(t))) {
        return false;
      }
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
  }, [recipes, favoritesOnly, activeCategory, activeGenre, tagFilters, query]);

  const selectedEffectiveTags = selectedRecipe ? selectedRecipe.tags : [];
  const selectedToTryRemoved = Boolean(
    selectedRecipe &&
      !selectedEffectiveTags.includes("To Try") &&
      (selectedRecipe.source_file?.startsWith("To Try/") || recentlyRemovedToTry[selectedRecipe.id])
  );
  const hasActiveFilters =
    Boolean(query) ||
    favoritesOnly ||
    activeCategory !== "All" ||
    activeGenre !== "All" ||
    Object.keys(tagFilters).length > 0;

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

      {selectedId &&
        (detailLoading || !selectedRecipe ? (
          <div className="mx-auto max-w-5xl px-5 py-20 text-center text-sm" style={{ color: "var(--text-muted)" }}>
            {error ? error : "Loading recipe..."}
          </div>
        ) : isEditing ? (
          <RecipeEditorView
            recipe={selectedRecipe}
            imageUrl={cookbookAssetUrl(selectedRecipe.image, cacheBust)}
            availableCategories={indexData?.categories ?? CATEGORY_ORDER}
            availableGenres={indexData?.genres ?? []}
            suggestedTags={availableTags.map((t) => t.name)}
            onSaved={handleRecipeSaved}
            onDone={() => {
              setIsEditing(false);
              showToast(`Saved ${selectedRecipe.title}`);
            }}
          />
        ) : (
          <RecipeDetailView
            recipe={selectedRecipe}
            effectiveTags={selectedEffectiveTags}
            toTryRemoved={selectedToTryRemoved}
            isFavorite={Boolean(selectedRecipe.favorite)}
            onToggleFavorite={(id, title) => void handleToggleFavorite(id, title, selectedRecipe.favorite)}
            onToggleToTry={(id, title, active) => void handleToggleToTry(id, title, active)}
            onStartEdit={() => void handleStartEdit()}
            startingEdit={startingEdit}
            onBack={goHome}
            cacheBust={cacheBust}
          />
        ))}

      <main className={selectedId ? "hidden" : "pb-20"} hidden={Boolean(selectedId)}>
          <FilterBar
            categories={categories}
            activeCategory={activeCategory}
            onSelectCategory={setActiveCategory}
            genres={genresForCategory}
            activeGenre={activeGenre}
            onSelectGenre={setActiveGenre}
            tags={availableTags}
            tagFilters={tagFilters}
            onCycleTag={cycleTagFilter}
            onClearTags={() => setTagFilters({})}
            favoritesOnly={favoritesOnly}
            favoritesCount={favoritesCount}
            onToggleFavoritesOnly={() => setFavoritesOnly((v) => !v)}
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
                  Try clearing your search or switching category, genre, or tag filters.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setFavoritesOnly(false);
                      setActiveCategory("All");
                      setActiveGenre("All");
                      setTagFilters({});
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
                    tags={recipe.tags}
                    isFavorite={Boolean(recipe.favorite)}
                    onToggleFavorite={(id, title) => void handleToggleFavorite(id, title, recipe.favorite)}
                    onSelect={openRecipe}
                    onRemoveToTry={(id, title) => void handleToggleToTry(id, title, false)}
                    cacheBust={cacheBust}
                  />
                ))}
              </div>
            )}
          </section>
      </main>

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
