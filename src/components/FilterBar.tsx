import { Tag } from "lucide-react";

interface FilterBarProps {
  categories: Array<{ name: string; count: number }>;
  activeCategory: string;
  onSelectCategory: (category: string) => void;
  genres: string[];
  activeGenre: string;
  onSelectGenre: (genre: string) => void;
  tags: Array<{ name: string; count: number }>;
  activeTag: string;
  onSelectTag: (tag: string) => void;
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
  activeTag,
  onSelectTag,
  totalVisible
}: FilterBarProps) {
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

      {/* Tags strip (HelloFresh, To Try, etc.) */}
      {tags.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1 text-[11px] font-medium tracking-[0.12em] uppercase"
            style={{ color: "var(--text-faint)" }}
          >
            <Tag className="h-3 w-3" />
            Tags
          </span>

          {tags.map((tag) => {
            const isActive = activeTag === tag.name;
            return (
              <button
                key={tag.name}
                type="button"
                onClick={() => onSelectTag(isActive ? "All" : tag.name)}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors"
                style={
                  isActive
                    ? {
                        backgroundColor: "var(--accent-soft)",
                        borderColor: "var(--accent)",
                        color: "var(--accent)"
                      }
                    : {
                        backgroundColor: "transparent",
                        borderColor: "var(--border-strong)",
                        color: "var(--text-muted)"
                      }
                }
              >
                <span>{tag.name}</span>
                <span className="text-[10px] opacity-70 tabular-nums">{tag.count}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
