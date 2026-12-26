import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  Flame,
  Heart,
  Pencil,
  Printer,
  RotateCcw,
  Users,
  X
} from "lucide-react";
import type { RecipeDetail } from "../types";
import { formatDuration, formatQuantity, formatServings, formatUnit } from "../lib/format";
import { cookbookAssetUrl } from "../lib/library";
import { useWakeLock } from "../lib/useWakeLock";
import { RecipePdfModal } from "./RecipePdfModal";

interface RecipeDetailViewProps {
  recipe: RecipeDetail;
  effectiveTags: string[];
  toTryRemoved: boolean;
  isFavorite: boolean;
  onToggleFavorite: (id: string, title: string) => void;
  onToggleToTry: (id: string, title: string, active: boolean) => void;
  onStartEdit: () => void;
  startingEdit?: boolean;
  onBack: () => void;
  cacheBust?: string;
}

const SCALE_OPTIONS = [0.5, 1, 1.5, 2];

export function RecipeDetailView({
  recipe,
  effectiveTags,
  toTryRemoved,
  isFavorite,
  onToggleFavorite,
  onToggleToTry,
  onStartEdit,
  startingEdit = false,
  onBack,
  cacheBust
}: RecipeDetailViewProps) {
  const storageKey = `recipebox-checks:${recipe.id}`;
  const [scale, setScale] = useState(1);
  const [cookMode, setCookMode] = useState(false);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [showPdf, setShowPdf] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const { locked: wakeLocked } = useWakeLock(cookMode);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setChecked(raw ? (JSON.parse(raw) as Record<string, boolean>) : {});
    } catch {
      setChecked({});
    }
    setScale(1);
    setActiveStep(null);
  }, [storageKey]);

  const toggleCheck = (key: string) => {
    setChecked((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const clearChecks = () => {
    setChecked({});
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore
    }
  };

  const checkedCount = useMemo(() => Object.values(checked).filter(Boolean).length, [checked]);
  const imageUrl = cookbookAssetUrl(recipe.image, cacheBust);
  const totalMinutes =
    recipe.prep_minutes !== null || recipe.cook_minutes !== null
      ? (recipe.prep_minutes || 0) + (recipe.cook_minutes || 0)
      : null;

  return (
    <article className="mx-auto max-w-5xl px-5 pt-6 pb-20 sm:px-8 sm:pt-8">
      {/* Top action bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm transition-opacity hover:opacity-75"
          style={{ color: "var(--text-muted)" }}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Recipes
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFavorite(recipe.id, recipe.title)}
            aria-pressed={isFavorite}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors hover:opacity-85"
            style={
              isFavorite
                ? {
                    borderColor: "var(--favorite)",
                    backgroundColor: "var(--favorite-soft)",
                    color: "var(--favorite)"
                  }
                : {
                    borderColor: "var(--border-strong)",
                    backgroundColor: "var(--surface)",
                    color: "var(--text-muted)"
                  }
            }
          >
            <Heart className={`h-3.5 w-3.5 ${isFavorite ? "fill-current" : ""}`} />
            <span>{isFavorite ? "Favorited" : "Favorite"}</span>
          </button>

          {recipe.source_url && (
            <a
              href={recipe.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors hover:opacity-85"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--surface)",
                color: "var(--text-muted)"
              }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Source Site
            </a>
          )}

          <button
            type="button"
            onClick={onStartEdit}
            disabled={startingEdit}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors hover:opacity-85 disabled:opacity-60"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface)",
              color: "var(--text)"
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
            {startingEdit ? "Opening…" : "Edit"}
          </button>

          <button
            type="button"
            onClick={() => setShowPdf(true)}
            className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors hover:opacity-85"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--surface)",
              color: "var(--text)"
            }}
          >
            <Printer className="h-3.5 w-3.5" />
            PDF / Print
          </button>

          <button
            type="button"
            onClick={() => setCookMode((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition-all"
            style={
              cookMode
                ? {
                    backgroundColor: "var(--accent)",
                    borderColor: "var(--accent)",
                    color: "var(--accent-contrast)"
                  }
                : {
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--accent)",
                    color: "var(--accent)"
                  }
            }
          >
            <Flame className="h-3.5 w-3.5" />
            <span>{cookMode ? (wakeLocked ? "Cook Mode · Awake" : "Cook Mode On") : "Cook Mode"}</span>
          </button>
        </div>
      </div>

      {/* Hero section */}
      {!cookMode && (
        <div
          className="grid gap-6 border p-5 sm:grid-cols-[280px_1fr] sm:gap-8 sm:p-7 md:grid-cols-[320px_1fr]"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)"
          }}
        >
          <div
            className="aspect-square w-full overflow-hidden"
            style={{ backgroundColor: "var(--surface-subtle)" }}
          >
            {imageUrl ? (
              <img src={imageUrl} alt={recipe.title} className="h-full w-full object-cover" />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center text-xs tracking-widest uppercase"
                style={{ color: "var(--text-faint)" }}
              >
                No Photo
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium tracking-[0.12em] uppercase">
                <span style={{ color: "var(--accent)" }}>{recipe.category}</span>
                <span style={{ color: "var(--text-faint)" }}>·</span>
                <span style={{ color: "var(--text-muted)" }}>{recipe.genre}</span>
              </div>

              <h1
                className="font-display mt-2 text-3xl leading-tight font-medium tracking-tight sm:text-4xl"
                style={{ color: "var(--text)" }}
              >
                {recipe.title}
              </h1>

              {recipe.subtitle && (
                <p className="mt-3 text-sm leading-relaxed sm:text-base" style={{ color: "var(--text-muted)" }}>
                  {recipe.subtitle}
                </p>
              )}

              {(effectiveTags.length > 0 || toTryRemoved) && (
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {effectiveTags.map((tag) => {
                    if (tag === "To Try") {
                      return (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                          style={{
                            borderColor: "var(--accent)",
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)"
                          }}
                        >
                          <span>To Try</span>
                          <button
                            type="button"
                            title='Remove "To Try" tag (mark as tried)'
                            aria-label="Remove To Try tag"
                            onClick={() => onToggleToTry(recipe.id, recipe.title, false)}
                            className="rounded-full p-0.5 transition-opacity hover:opacity-70"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    }

                    const isSourceTag = tag === "HelloFresh" || tag === "TikTok";
                    return (
                      <span
                        key={tag}
                        className="rounded-full border px-2.5 py-0.5 text-[11px]"
                        style={
                          isSourceTag
                            ? {
                                borderColor: "var(--border-strong)",
                                backgroundColor: "var(--surface-subtle)",
                                color: "var(--text)",
                                fontWeight: 500
                              }
                            : {
                                borderColor: "var(--border)",
                                backgroundColor: "var(--bg)",
                                color: "var(--text-muted)"
                              }
                        }
                      >
                        {tag}
                      </span>
                    );
                  })}

                  {toTryRemoved && (
                    <button
                      type="button"
                      onClick={() => onToggleToTry(recipe.id, recipe.title, true)}
                      className="rounded-full border border-dashed px-2.5 py-0.5 text-[11px] transition-opacity hover:opacity-80"
                      style={{
                        borderColor: "var(--border-strong)",
                        color: "var(--text-faint)"
                      }}
                    >
                      + Restore "To Try"
                    </button>
                  )}
                </div>
              )}
            </div>

            <div
              className="mt-6 grid grid-cols-3 gap-3 border-t pt-4"
              style={{ borderColor: "var(--border)" }}
            >
              <div>
                <p className="text-[10px] tracking-[0.14em] uppercase" style={{ color: "var(--text-faint)" }}>
                  Prep
                </p>
                <p className="mt-0.5 text-sm font-medium tabular-nums" style={{ color: "var(--text)" }}>
                  {formatDuration(recipe.prep_minutes) || "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.14em] uppercase" style={{ color: "var(--text-faint)" }}>
                  Cook
                </p>
                <p className="mt-0.5 text-sm font-medium tabular-nums" style={{ color: "var(--text)" }}>
                  {formatDuration(recipe.cook_minutes) || "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] tracking-[0.14em] uppercase" style={{ color: "var(--text-faint)" }}>
                  Total
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-sm font-medium tabular-nums" style={{ color: "var(--text)" }}>
                  <Clock className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                  {formatDuration(totalMinutes) || "—"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {cookMode && (
        <div
          className="mb-6 flex flex-wrap items-baseline justify-between gap-2 border-b pb-4"
          style={{ borderColor: "var(--border)" }}
        >
          <h1 className="font-display text-3xl font-medium" style={{ color: "var(--text)" }}>
            {recipe.title}
          </h1>
          <span className="text-xs tracking-[0.12em] uppercase" style={{ color: "var(--accent)" }}>
            {recipe.category} · {recipe.genre}
          </span>
        </div>
      )}

      {/* Handwriting warning banner */}
      {recipe.handwriting_warnings.length > 0 && (
        <div
          className="mt-6 flex flex-col gap-3 border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          style={{
            backgroundColor: "var(--warning-bg)",
            borderColor: "var(--warning-border)",
            color: "var(--warning-text)"
          }}
        >
          <div className="flex items-start gap-2.5 text-xs leading-relaxed sm:text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              {recipe.handwriting_warnings.map((w, idx) => (
                <p key={idx}>{w}</p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Ingredients + Method body */}
      <div className={`mt-8 grid gap-8 ${cookMode ? "lg:grid-cols-[360px_1fr]" : "lg:grid-cols-[320px_1fr]"}`}>
        {/* Ingredients column */}
        <section
          className="h-fit border p-5 sm:p-6"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)"
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              className="text-xs font-semibold tracking-[0.16em] uppercase"
              style={{ color: "var(--text)" }}
            >
              Ingredients
            </h2>
            {checkedCount > 0 && (
              <button
                type="button"
                onClick={clearChecks}
                className="inline-flex items-center gap-1 text-xs transition-opacity hover:opacity-75"
                style={{ color: "var(--text-faint)" }}
              >
                <RotateCcw className="h-3 w-3" />
                Clear
              </button>
            )}
          </div>

          {/* Serving scaler */}
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-2 border-y py-3"
            style={{ borderColor: "var(--border)" }}
          >
            <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
              <Users className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
              {formatServings(recipe.servings, scale) || "Scale"}
            </span>
            <div className="flex items-center gap-1">
              {SCALE_OPTIONS.map((opt) => {
                const isSelected = scale === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setScale(opt)}
                    className="rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums transition-colors"
                    style={
                      isSelected
                        ? {
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-contrast)"
                          }
                        : {
                            backgroundColor: "var(--bg)",
                            color: "var(--text-muted)"
                          }
                    }
                  >
                    {opt}×
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ingredient groups */}
          <div className="mt-4 space-y-5">
            {recipe.ingredients.map((group, gIdx) => (
              <div key={gIdx}>
                {group.group && (
                  <h3
                    className="mb-2.5 text-[11px] font-semibold tracking-[0.12em] uppercase"
                    style={{ color: "var(--accent)" }}
                  >
                    {group.group}
                  </h3>
                )}

                <ul className="space-y-2.5">
                  {group.items.map((ing, iIdx) => {
                    const key = `${gIdx}-${iIdx}`;
                    const isChecked = Boolean(checked[key]);
                    const qty = formatQuantity(ing.quantity, scale);
                    const unit = formatUnit(ing.unit, ing.quantity, scale);
                    const amountPrefix = [qty, unit].filter(Boolean).join(" ");

                    return (
                      <li key={key}>
                        <button
                          type="button"
                          onClick={() => toggleCheck(key)}
                          className="group flex w-full items-start gap-3 text-left"
                        >
                          <span
                            className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-sm border transition-colors"
                            style={
                              isChecked
                                ? {
                                    backgroundColor: "var(--accent)",
                                    borderColor: "var(--accent)",
                                    color: "var(--accent-contrast)"
                                  }
                                : {
                                    borderColor: "var(--border-strong)",
                                    backgroundColor: "transparent"
                                  }
                            }
                          >
                            {isChecked && <Check className="h-3 w-3 stroke-[2.5]" />}
                          </span>

                          <span
                            className={`${cookMode ? "text-base leading-relaxed" : "text-sm leading-snug"} transition-opacity ${
                              isChecked ? "line-through opacity-45" : ""
                            }`}
                            style={{ color: "var(--text)" }}
                          >
                            {amountPrefix && (
                              <strong className="mr-1.5 font-semibold tabular-nums">{amountPrefix}</strong>
                            )}
                            <span>{ing.item}</span>
                            {ing.notes && (
                              <span className="ml-1" style={{ color: "var(--text-muted)" }}>
                                ({ing.notes})
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Method column */}
        <section className="space-y-6">
          <div
            className="border p-5 sm:p-7"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)"
            }}
          >
            <div className="flex items-center justify-between">
              <h2
                className="text-xs font-semibold tracking-[0.16em] uppercase"
                style={{ color: "var(--text)" }}
              >
                Method
              </h2>
              <span className="text-[11px]" style={{ color: "var(--text-faint)" }}>
                Tap a step to focus
              </span>
            </div>

            <ol className="mt-5">
              {recipe.steps.map((step, idx) => {
                const isFocused = activeStep === idx;
                return (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => setActiveStep((prev) => (prev === idx ? null : idx))}
                      className="flex w-full items-start gap-4 border p-3.5 text-left transition-all"
                      style={{
                        borderColor: isFocused ? "var(--accent)" : "transparent",
                        backgroundColor: isFocused ? "var(--accent-soft)" : "transparent"
                      }}
                    >
                      <span
                        className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums"
                        style={
                          isFocused
                            ? {
                                backgroundColor: "var(--accent)",
                                color: "var(--accent-contrast)"
                              }
                            : {
                                backgroundColor: "var(--surface-subtle)",
                                color: "var(--text-muted)"
                              }
                        }
                      >
                        {idx + 1}
                      </span>
                      <p
                        className={
                          cookMode
                            ? "text-lg leading-relaxed"
                            : "text-sm leading-relaxed sm:text-[15px]"
                        }
                        style={{ color: "var(--text)" }}
                      >
                        {step}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          {recipe.notes.length > 0 && (
            <div
              className="border p-5 sm:p-6"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)"
              }}
            >
              <h2
                className="text-xs font-semibold tracking-[0.16em] uppercase"
                style={{ color: "var(--text)" }}
              >
                Notes
              </h2>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                {recipe.notes.map((note, idx) => (
                  <li key={idx}>• {note}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {showPdf && (
        <RecipePdfModal
          recipe={recipe}
          effectiveTags={effectiveTags}
          scale={scale}
          imageUrl={imageUrl}
          onClose={() => setShowPdf(false)}
        />
      )}
    </article>
  );
}
