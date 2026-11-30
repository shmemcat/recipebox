import { Clock, FileWarning } from "lucide-react";
import type { RecipeSummary } from "../types";
import { formatDuration } from "../lib/format";
import { cookbookAssetUrl } from "../lib/library";

interface RecipeCardProps {
  recipe: RecipeSummary;
  onSelect: (id: string) => void;
  cacheBust?: string;
}

export function RecipeCard({ recipe, onSelect, cacheBust }: RecipeCardProps) {
  const imageUrl = cookbookAssetUrl(recipe.image, cacheBust);
  const timeLabel = formatDuration(recipe.total_minutes);

  return (
    <button
      type="button"
      onClick={() => onSelect(recipe.id)}
      className="group flex flex-col overflow-hidden border text-left transition-all duration-200 hover:-translate-y-0.5 focus:outline-none"
      style={{
        backgroundColor: "var(--surface)",
        borderColor: "var(--border)"
      }}
    >
      <div
        className="relative aspect-square w-full overflow-hidden"
        style={{ backgroundColor: "var(--surface-subtle)" }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={recipe.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center text-xs tracking-widest uppercase"
            style={{ color: "var(--text-faint)" }}
          >
            No Photo
          </div>
        )}

        {recipe.has_warnings && (
          <span
            title="Includes a handwriting verification note"
            className="absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-full border backdrop-blur-sm"
            style={{
              backgroundColor: "var(--warning-bg)",
              borderColor: "var(--warning-border)",
              color: "var(--warning-text)"
            }}
          >
            <FileWarning className="h-3.5 w-3.5" />
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-medium tracking-[0.12em] uppercase"
              style={{ color: "var(--accent)" }}
            >
              {recipe.genre}
            </span>
            {timeLabel && (
              <span
                className="inline-flex items-center gap-1 text-[11px] tabular-nums"
                style={{ color: "var(--text-faint)" }}
              >
                <Clock className="h-3 w-3" />
                {timeLabel}
              </span>
            )}
          </div>

          <h2
            className="font-display text-lg leading-snug font-medium tracking-tight dark:text-[1.35rem]"
            style={{ color: "var(--text)" }}
          >
            {recipe.title}
          </h2>

          {recipe.subtitle && (
            <p
              className="mt-1.5 line-clamp-2 text-xs leading-relaxed"
              style={{ color: "var(--text-muted)" }}
            >
              {recipe.subtitle}
            </p>
          )}
        </div>

        <div
          className="mt-4 flex items-center justify-between border-t pt-3 text-[11px]"
          style={{
            borderColor: "var(--border)",
            color: "var(--text-faint)"
          }}
        >
          <span>{recipe.category}</span>
          {recipe.tags.includes("To Try") && (
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)"
              }}
            >
              To Try
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
