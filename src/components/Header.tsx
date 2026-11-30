import { Moon, RefreshCw, Search, Sun, X } from "lucide-react";

interface HeaderProps {
  query: string;
  onQueryChange: (value: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onHomeClick: () => void;
  showSearch: boolean;
}

export function Header({
  query,
  onQueryChange,
  onRefresh,
  refreshing,
  theme,
  onToggleTheme,
  onHomeClick,
  showSearch
}: HeaderProps) {
  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--bg) 90%, transparent)",
        borderColor: "var(--border)"
      }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <button
          type="button"
          onClick={onHomeClick}
          className="group flex items-baseline gap-2.5 text-left focus:outline-none"
        >
          <span
            className="text-sm font-semibold tracking-[0.22em] uppercase transition-colors"
            style={{ color: "var(--text)" }}
          >
            Recipebox
          </span>
          <span
            className="hidden h-1.5 w-1.5 rounded-full sm:inline-block"
            style={{ backgroundColor: "var(--accent)" }}
          />
        </button>

        {showSearch && (
          <div className="relative hidden max-w-md flex-1 sm:block">
            <Search
              className="pointer-events-none absolute top-1/2 left-0 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--text-faint)" }}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search dishes or ingredients..."
              aria-label="Search dishes or ingredients"
              className="w-full border-b bg-transparent py-1.5 pr-7 pl-6 text-sm transition-colors focus:outline-none"
              style={{
                borderColor: query ? "var(--accent)" : "var(--border-strong)",
                color: "var(--text)"
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-0 -translate-y-1/2 p-1 transition-opacity hover:opacity-70"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh recipes from library"
            aria-label="Refresh recipes"
            className="flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors hover:opacity-85 disabled:opacity-50"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: "var(--text-muted)"
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === "dark" ? "Switch to Nordic Minimalist (Light)" : "Switch to Midnight Bistro (Dark)"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-9 w-9 items-center justify-center rounded-full border transition-colors hover:opacity-85"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--surface)",
              color: theme === "dark" ? "var(--accent)" : "var(--text-muted)"
            }}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {showSearch && (
        <div className="px-5 pb-3.5 sm:hidden">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-0 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--text-faint)" }}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search dishes or ingredients..."
              aria-label="Search dishes or ingredients"
              className="w-full border-b bg-transparent py-1.5 pr-7 pl-6 text-sm focus:outline-none"
              style={{
                borderColor: query ? "var(--accent)" : "var(--border-strong)",
                color: "var(--text)"
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-0 -translate-y-1/2 p-1"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
