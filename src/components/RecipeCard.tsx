import { Clock, FileWarning, Heart, UtensilsCrossed, X } from "lucide-react";
import type { RecipeSummary } from "../types";
import { formatDuration } from "../lib/format";
import { cookbookAssetUrl } from "../lib/library";

interface RecipeCardProps {
  recipe: RecipeSummary;
  tags: string[];
  isFavorite: boolean;
  onToggleFavorite: (id: string, title: string) => void;
  onSelect: (id: string) => void;
  onRemoveToTry: (id: string, title: string) => void;
  cacheBust?: string;
}

export function RecipeCard({
  recipe,
  tags,
  isFavorite,
  onToggleFavorite,
  onSelect,
  onRemoveToTry,
  cacheBust
}: RecipeCardProps) {
  const imageUrl = cookbookAssetUrl(recipe.image, cacheBust);
  const timeLabel = formatDuration(recipe.total_minutes);
  const hasHelloFresh = tags.includes("HelloFresh");
  const hasTikTok = tags.includes("TikTok");
  const hasFreezerMeals = tags.includes("Freezer Meals");
  const hasToTry = tags.includes("To Try");

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(recipe.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(recipe.id);
        }
      }}
      className="group flex cursor-pointer flex-col overflow-hidden border text-left transition-all duration-200 hover:-translate-y-0.5 focus:outline-none"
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
            className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-6 text-center"
            style={{ color: "var(--text-faint)" }}
          >
            <UtensilsCrossed className="h-7 w-7 stroke-[1.25] opacity-45" />
            <span className="text-[10px] tracking-[0.18em] uppercase opacity-70">
              {recipe.genre} · {recipe.category}
            </span>
          </div>
        )}

        <button
          type="button"
          title={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
          aria-label={isFavorite ? `Remove ${recipe.title} from Favorites` : `Add ${recipe.title} to Favorites`}
          aria-pressed={isFavorite}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(recipe.id, recipe.title);
          }}
          className={`absolute top-3 left-3 flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-sm transition-all ${
            isFavorite ? "opacity-100" : "opacity-80 hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
          }`}
          style={
            isFavorite
              ? {
                  backgroundColor: "color-mix(in srgb, var(--surface) 92%, transparent)",
                  borderColor: "var(--favorite)",
                  color: "var(--favorite)"
                }
              : {
                  backgroundColor: "color-mix(in srgb, var(--surface) 84%, transparent)",
                  borderColor: "var(--border-strong)",
                  color: "var(--text-muted)"
                }
          }
        >
          <Heart className={`h-4 w-4 ${isFavorite ? "fill-current" : ""}`} />
        </button>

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
            className="font-display text-[1.35rem] leading-snug font-medium tracking-tight"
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
          className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-[11px]"
          style={{
            borderColor: "var(--border)",
            color: "var(--text-faint)"
          }}
        >
          <span>{recipe.category}</span>

          <div className="flex flex-wrap items-center gap-1.5">
            {hasHelloFresh && (
              <span
                className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg)",
                  color: "var(--text-muted)"
                }}
              >
                HelloFresh
              </span>
            )}

            {hasTikTok && (
              <span
                className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg)",
                  color: "var(--text-muted)"
                }}
              >
                TikTok
              </span>
            )}

            {hasFreezerMeals && (
              <span
                className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg)",
                  color: "var(--text-muted)"
                }}
              >
                Freezer Meals
              </span>
            )}

            {hasToTry && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)"
                }}
              >
                <span>To Try</span>
                <button
                  type="button"
                  title='Remove "To Try" tag'
                  aria-label={`Remove To Try tag from ${recipe.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveToTry(recipe.id, recipe.title);
                  }}
                  className="rounded-full p-0.5 transition-opacity hover:opacity-70"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
