import { Heart, Minus, Plus, Tag } from "lucide-react";

export type TagFilterState = "include" | "exclude";

interface FilterBarProps {
  categories: Array<{ name: string; count: number }>;
  activeCategory: string;
  onSelectCategory: (category: string) => void;
  genres: string[];
  activeGenre: string;
  onSelectGenre: (genre: string) => void;
  tags: Array<{ name: string; count: number }>;
  tagFilters: Record<string, TagFilterState>;
  onCycleTag: (tag: string) => void;
  onClearTags: () => void;
  favoritesOnly: boolean;
  favoritesCount: number;
  onToggleFavoritesOnly: () => void;
  totalVisible: number;
}

export function FilterBar({
  categories,
  activeCategory,
  onSelectCategory,
  genres,
  activeGenre,
  onSelectGenre,
  tags,
  tagFilters,
  onCycleTag,
  onClearTags,
  favoritesOnly,
  favoritesCount,
  onToggleFavoritesOnly,
  totalVisible
}: FilterBarProps) {
  const activeTagCount = Object.keys(tagFilters).length;

  return (
    <section className="mx-auto max-w-6xl px-5 pt-6 pb-2 sm:px-8 sm:pt-8">
      {/* Category row */}
      <div
        className="no-scrollbar flex items-center gap-6 overflow-x-auto border-b"
        style={{ borderColor: "var(--border)" }}
      >
        {categories.map((cat) => {
          const isActive = activeCategory === cat.name;
          return (
            <button
              key={cat.name}
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              className="relative shrink-0 pb-3 text-sm transition-colors"
              style={{
                color: isActive ? "var(--text)" : "var(--text-muted)",
                fontWeight: isActive ? 600 : 400
              }}
            >
              <span>{cat.name}</span>
              <span
                className="ml-1.5 text-xs tabular-nums"
                style={{ color: isActive ? "var(--accent)" : "var(--text-faint)" }}
              >
                {cat.count}
              </span>
              {isActive && (
                <span
                  className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full"
                  style={{ backgroundColor: "var(--accent)" }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Genre pills + count */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectGenre("All")}
            className="rounded-full border px-3 py-1 text-xs font-medium transition-colors"
            style={
              activeGenre === "All"
                ? {
                    backgroundColor: "var(--accent)",
                    borderColor: "var(--accent)",
                    color: "var(--accent-contrast)"
                  }
                : {
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--text-muted)"
                  }
            }
          >
            All Genres
          </button>

          {genres.map((genre) => {
            const isActive = activeGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                onClick={() => onSelectGenre(genre)}
                className="rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                style={
                  isActive
                    ? {
                        backgroundColor: "var(--accent)",
                        borderColor: "var(--accent)",
                        color: "var(--accent-contrast)"
                      }
                    : {
                        backgroundColor: "var(--surface)",
                        borderColor: "var(--border)",
                        color: "var(--text-muted)"
                      }
                }
              >
                {genre}
              </button>
            );
          })}
        </div>

        <p className="text-xs tabular-nums" style={{ color: "var(--text-faint)" }}>
          {totalVisible} {totalVisible === 1 ? "recipe" : "recipes"}
        </p>
      </div>

      {/* Favorites + 3-state Include / Exclude Tags strip */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleFavoritesOnly}
          className="inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-medium transition-colors"
          style={
            favoritesOnly
              ? {
                  backgroundColor: "var(--favorite-soft)",
                  borderColor: "var(--favorite)",
                  color: "var(--favorite)"
                }
              : {
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-muted)"
                }
          }
        >
          <Heart className={`h-3 w-3 ${favoritesOnly ? "fill-current" : ""}`} />
          <span>Favorites</span>
          <span className="text-[10px] opacity-75 tabular-nums">{favoritesCount}</span>
        </button>

        {tags.length > 0 && (
          <>
            <span className="mx-0.5 h-3.5 w-px" style={{ backgroundColor: "var(--border-strong)" }} />

            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium tracking-[0.12em] uppercase"
              style={{ color: "var(--text-faint)" }}
            >
              <Tag className="h-3 w-3" />
              Tags
            </span>

            {tags.map((tag) => {
              const mode = tagFilters[tag.name];
              const isInclude = mode === "include";
              const isExclude = mode === "exclude";

              return (
                <button
                  key={tag.name}
                  type="button"
                  onClick={() => onCycleTag(tag.name)}
                  title={
                    isInclude
                      ? `Showing only "${tag.name}" — click again to hide "${tag.name}"`
                      : isExclude
                        ? `Hiding "${tag.name}" — click again to reset`
                        : `Click to filter by "${tag.name}" (click twice to hide)`
                  }
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors"
                  style={
                    isInclude
                      ? {
                          backgroundColor: "var(--accent-soft)",
                          borderColor: "var(--accent)",
                          color: "var(--accent)"
                        }
                      : isExclude
                        ? {
                            backgroundColor: "var(--exclude-bg)",
                            borderColor: "var(--exclude-border)",
                            color: "var(--exclude-text)"
                          }
                        : {
                            backgroundColor: "transparent",
                            borderColor: "var(--border-strong)",
                            color: "var(--text-muted)"
                          }
                  }
                >
                  {isInclude && <Plus className="h-3 w-3 stroke-[2.5]" />}
                  {isExclude && <Minus className="h-3 w-3 stroke-[2.5]" />}
                  <span className={isExclude ? "line-through" : ""}>{tag.name}</span>
                  {!isExclude && <span className="text-[10px] opacity-70 tabular-nums">{tag.count}</span>}
                </button>
              );
            })}

            {activeTagCount > 0 ? (
              <button
                type="button"
                onClick={onClearTags}
                className="ml-1 text-[11px] underline decoration-dotted underline-offset-4 transition-opacity hover:opacity-75"
                style={{ color: "var(--text-faint)" }}
              >
                Clear
              </button>
            ) : (
              <span className="ml-1 hidden text-[11px] sm:inline" style={{ color: "var(--text-faint)" }}>
                Click once to include · twice to hide
              </span>
            )}
          </>
        )}
      </div>
    </section>
  );
}
