import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  X
} from "lucide-react";
import type { RecipeDetail } from "../types";
import { parseQuantityInput } from "../lib/format";
import {
  createDraftUid,
  useRecipeAutosave,
  type IngredientItemDraft
} from "../lib/useRecipeAutosave";

interface RecipeEditorViewProps {
  recipe: RecipeDetail;
  imageUrl: string | null;
  availableCategories: string[];
  availableGenres: string[];
  suggestedTags: string[];
  onSaved: (updated: RecipeDetail) => void;
  onDone: () => void;
}

function AutoTextarea({
  value,
  onChange,
  placeholder,
  ariaLabel,
  rows = 2
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel: string;
  rows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel}
      rows={rows}
      className="w-full resize-none border px-3 py-2 text-sm leading-relaxed outline-none transition-colors focus:border-[var(--accent)]"
      style={{
        backgroundColor: "var(--bg)",
        borderColor: "var(--border-strong)",
        color: "var(--text)"
      }}
    />
  );
}

function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

const INPUT_CLASS =
  "w-full border px-3 py-2 text-sm outline-none transition-colors focus:border-[var(--accent)]";

const INPUT_STYLE = {
  backgroundColor: "var(--bg)",
  borderColor: "var(--border-strong)",
  color: "var(--text)"
};

export function RecipeEditorView({
  recipe,
  imageUrl,
  availableCategories,
  availableGenres,
  suggestedTags,
  onSaved,
  onDone
}: RecipeEditorViewProps) {
  const {
    draft,
    setDraft,
    status,
    canRevert,
    invalidReason,
    errorMessage,
    saveNow,
    revertToInitial
  } = useRecipeAutosave({ recipe, onSaved });

  const [tagInput, setTagInput] = useState("");
  const [finishing, setFinishing] = useState(false);

  const handleDone = async () => {
    setFinishing(true);
    try {
      const ok = await saveNow({ commitNow: true });
      if (ok) {
        onDone();
      }
    } finally {
      setFinishing(false);
    }
  };

  const addTag = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setDraft((prev) => ({
      ...prev,
      tags: prev.tags.includes(trimmed) ? prev.tags : [...prev.tags, trimmed]
    }));
    setTagInput("");
  };

  const removeTag = (tag: string) => {
    setDraft((prev) => ({
      ...prev,
      tags: prev.tags.filter((t) => t !== tag)
    }));
  };

  const updateIngredientItem = (
    groupIdx: number,
    itemIdx: number,
    patch: Partial<IngredientItemDraft>
  ) => {
    setDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((g, gi) =>
        gi !== groupIdx
          ? g
          : {
              ...g,
              items: g.items.map((item, ii) => (ii !== itemIdx ? item : { ...item, ...patch }))
            }
      )
    }));
  };

  const addIngredientRow = (groupIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((g, gi) =>
        gi !== groupIdx
          ? g
          : {
              ...g,
              items: [
                ...g.items,
                { uid: createDraftUid("ing"), qtyText: "", unit: "", item: "", notes: "" }
              ]
            }
      )
    }));
  };

  const removeIngredientRow = (groupIdx: number, itemIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((g, gi) => {
        if (gi !== groupIdx) return g;
        const nextItems = g.items.filter((_, ii) => ii !== itemIdx);
        return {
          ...g,
          items:
            nextItems.length > 0
              ? nextItems
              : [{ uid: createDraftUid("ing"), qtyText: "", unit: "", item: "", notes: "" }]
        };
      })
    }));
  };

  const moveIngredientRow = (groupIdx: number, from: number, to: number) => {
    setDraft((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((g, gi) =>
        gi !== groupIdx ? g : { ...g, items: moveItem(g.items, from, to) }
      )
    }));
  };

  const addIngredientGroup = () => {
    setDraft((prev) => ({
      ...prev,
      ingredients: [
        ...prev.ingredients,
        {
          uid: createDraftUid("grp"),
          group: "",
          items: [{ uid: createDraftUid("ing"), qtyText: "", unit: "", item: "", notes: "" }]
        }
      ]
    }));
  };

  const removeIngredientGroup = (groupIdx: number) => {
    setDraft((prev) => {
      const next = prev.ingredients.filter((_, gi) => gi !== groupIdx);
      return {
        ...prev,
        ingredients:
          next.length > 0
            ? next
            : [
                {
                  uid: createDraftUid("grp"),
                  group: "",
                  items: [{ uid: createDraftUid("ing"), qtyText: "", unit: "", item: "", notes: "" }]
                }
              ]
      };
    });
  };

  const unusedSuggestedTags = suggestedTags.filter((t) => !draft.tags.includes(t)).slice(0, 6);

  return (
    <article className="mx-auto max-w-5xl px-5 pt-6 pb-24 sm:px-8 sm:pt-8">
      {/* Top sticky edit toolbar */}
      <div
        className="sticky top-0 z-20 -mx-5 mb-6 flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 sm:-mx-8 sm:px-8"
        style={{
          backgroundColor: "var(--bg)",
          borderColor: "var(--border)"
        }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className="text-xs font-semibold tracking-[0.14em] uppercase"
            style={{ color: "var(--accent)" }}
          >
            Editing Recipe
          </span>
          <span
            className="rounded-full border px-2.5 py-0.5 text-[11px]"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--text-muted)"
            }}
          >
            Base 1× quantities
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Live save status pill */}
          {status === "saving" && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text-muted)"
              }}
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Saving…
            </span>
          )}

          {status === "dirty" && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text-muted)"
              }}
            >
              Unsaved…
            </span>
          )}

          {status === "saved" && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
              style={{
                borderColor: "var(--accent)",
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)"
              }}
            >
              <Check className="h-3.5 w-3.5" />
              Saved
            </span>
          )}

          {status === "idle" && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
              style={{
                borderColor: "var(--border)",
                color: "var(--text-faint)"
              }}
            >
              Autosave on
            </span>
          )}

          {status === "invalid" && invalidReason && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
              style={{
                borderColor: "var(--warning-border)",
                backgroundColor: "var(--warning-bg)",
                color: "var(--warning-text)"
              }}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {invalidReason}
            </span>
          )}

          {status === "error" && (
            <button
              type="button"
              onClick={() => void saveNow()}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-opacity hover:opacity-80"
              style={{
                borderColor: "var(--exclude-border)",
                backgroundColor: "var(--exclude-bg)",
                color: "var(--exclude-text)"
              }}
              title={errorMessage || "Save failed"}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Save failed · Retry
            </button>
          )}

          {canRevert && (
            <button
              type="button"
              onClick={() => void revertToInitial()}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-80"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--surface)",
                color: "var(--text-muted)"
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Revert
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleDone()}
            disabled={finishing || status === "invalid"}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-contrast)"
            }}
          >
            <Check className="h-3.5 w-3.5" />
            {finishing ? "Saving…" : "Done"}
          </button>
        </div>
      </div>

      {/* Metadata & Hero section */}
      <section
        className="grid gap-6 border p-5 sm:grid-cols-[200px_1fr] sm:p-7"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)"
        }}
      >
        <div
          className="aspect-square w-full max-w-[200px] overflow-hidden border"
          style={{
            backgroundColor: "var(--surface-subtle)",
            borderColor: "var(--border)"
          }}
        >
          {imageUrl ? (
            <img src={imageUrl} alt={draft.title || recipe.title} className="h-full w-full object-cover" />
          ) : (
            <div
              className="flex h-full w-full items-center justify-center text-xs tracking-widest uppercase"
              style={{ color: "var(--text-faint)" }}
            >
              No Photo
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <label
              className="mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase"
              style={{ color: "var(--text-faint)" }}
            >
              Title
            </label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Recipe title"
              className="font-display w-full border px-3 py-2 text-2xl font-medium outline-none transition-colors focus:border-[var(--accent)]"
              style={INPUT_STYLE}
            />
          </div>

          <div>
            <label
              className="mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase"
              style={{ color: "var(--text-faint)" }}
            >
              Subtitle
            </label>
            <input
              type="text"
              value={draft.subtitle}
              onChange={(e) => setDraft((prev) => ({ ...prev, subtitle: e.target.value }))}
              placeholder="Short one-line description"
              className={INPUT_CLASS}
              style={INPUT_STYLE}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                className="mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase"
                style={{ color: "var(--text-faint)" }}
              >
                Category
              </label>
              <input
                type="text"
                list="recipebox-categories-list"
                value={draft.category}
                onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
                placeholder="Dinner"
                className={INPUT_CLASS}
                style={INPUT_STYLE}
              />
              <datalist id="recipebox-categories-list">
                {availableCategories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                className="mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase"
                style={{ color: "var(--text-faint)" }}
              >
                Genre
              </label>
              <input
                type="text"
                list="recipebox-genres-list"
                value={draft.genre}
                onChange={(e) => setDraft((prev) => ({ ...prev, genre: e.target.value }))}
                placeholder="Italian"
                className={INPUT_CLASS}
                style={INPUT_STYLE}
              />
              <datalist id="recipebox-genres-list">
                {availableGenres.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label
                className="mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase"
                style={{ color: "var(--text-faint)" }}
              >
                Prep (min)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={draft.prepMinutesText}
                onChange={(e) => setDraft((prev) => ({ ...prev, prepMinutesText: e.target.value }))}
                placeholder="15"
                className={INPUT_CLASS}
                style={INPUT_STYLE}
              />
            </div>

            <div>
              <label
                className="mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase"
                style={{ color: "var(--text-faint)" }}
              >
                Cook (min)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={draft.cookMinutesText}
                onChange={(e) => setDraft((prev) => ({ ...prev, cookMinutesText: e.target.value }))}
                placeholder="25"
                className={INPUT_CLASS}
                style={INPUT_STYLE}
              />
            </div>

            <div>
              <label
                className="mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase"
                style={{ color: "var(--text-faint)" }}
              >
                Servings
              </label>
              <input
                type="text"
                value={draft.servingsAmountText}
                onChange={(e) => setDraft((prev) => ({ ...prev, servingsAmountText: e.target.value }))}
                placeholder="4"
                className={INPUT_CLASS}
                style={INPUT_STYLE}
              />
            </div>

            <div>
              <label
                className="mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase"
                style={{ color: "var(--text-faint)" }}
              >
                Yield Unit
              </label>
              <input
                type="text"
                value={draft.servingsUnit}
                onChange={(e) => setDraft((prev) => ({ ...prev, servingsUnit: e.target.value }))}
                placeholder="servings"
                className={INPUT_CLASS}
                style={INPUT_STYLE}
              />
            </div>
          </div>

          <div>
            <label
              className="mb-1 block text-[10px] font-semibold tracking-[0.14em] uppercase"
              style={{ color: "var(--text-faint)" }}
            >
              Source URL
            </label>
            <input
              type="url"
              value={draft.sourceUrl}
              onChange={(e) => setDraft((prev) => ({ ...prev, sourceUrl: e.target.value }))}
              placeholder="https://..."
              className={INPUT_CLASS}
              style={INPUT_STYLE}
            />
          </div>

          {/* Tags editor */}
          <div>
            <label
              className="mb-1.5 block text-[10px] font-semibold tracking-[0.14em] uppercase"
              style={{ color: "var(--text-faint)" }}
            >
              Tags
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {draft.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs"
                  style={{
                    borderColor: "var(--border-strong)",
                    backgroundColor: "var(--surface-subtle)",
                    color: "var(--text)"
                  }}
                >
                  <span>{tag}</span>
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                    className="rounded-full p-0.5 transition-opacity hover:opacity-65"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addTag(tagInput);
                }}
                className="inline-flex items-center gap-1"
              >
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  placeholder="+ Add tag"
                  className="w-28 rounded-full border px-2.5 py-0.5 text-xs outline-none focus:border-[var(--accent)]"
                  style={INPUT_STYLE}
                />
                {tagInput.trim() && (
                  <button
                    type="submit"
                    className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-contrast)"
                    }}
                  >
                    Add
                  </button>
                )}
              </form>
            </div>

            {unusedSuggestedTags.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px]" style={{ color: "var(--text-faint)" }}>
                  Quick add:
                </span>
                {unusedSuggestedTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => addTag(tag)}
                    className="rounded-full border border-dashed px-2 py-0.5 text-[11px] transition-opacity hover:opacity-80"
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--text-muted)"
                    }}
                  >
                    + {tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Handwriting warnings (editable / dismissible) */}
      {draft.handwritingWarnings.length > 0 && (
        <section
          className="mt-6 border p-4 sm:p-5"
          style={{
            backgroundColor: "var(--warning-bg)",
            borderColor: "var(--warning-border)",
            color: "var(--warning-text)"
          }}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] uppercase">
              <AlertTriangle className="h-4 w-4" />
              Handwriting Warnings
            </h2>
            <button
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, handwritingWarnings: [] }))}
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-75"
              style={{ borderColor: "var(--warning-border)" }}
            >
              Clear All
            </button>
          </div>
          <div className="space-y-2">
            {draft.handwritingWarnings.map((w, idx) => (
              <div key={w.uid} className="flex items-start gap-2">
                <input
                  type="text"
                  value={w.text}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      handwritingWarnings: prev.handwritingWarnings.map((item, i) =>
                        i === idx ? { ...item, text: e.target.value } : item
                      )
                    }))
                  }
                  aria-label={`Handwriting warning ${idx + 1}`}
                  className={INPUT_CLASS}
                  style={INPUT_STYLE}
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      handwritingWarnings: prev.handwritingWarnings.filter((_, i) => i !== idx)
                    }))
                  }
                  aria-label="Dismiss warning"
                  title="Dismiss warning"
                  className="mt-1 rounded-full border p-1.5 transition-opacity hover:opacity-75"
                  style={{ borderColor: "var(--warning-border)" }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Ingredients section */}
      <section
        className="mt-8 border p-5 sm:p-6"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)"
        }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-xs font-semibold tracking-[0.16em] uppercase"
              style={{ color: "var(--text)" }}
            >
              Ingredients
            </h2>
            <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-faint)" }}>
              Fractions like <code>1/2</code> or <code>1 1/2</code> scale automatically. Leave Qty blank for “to taste”.
            </p>
          </div>
          <button
            type="button"
            onClick={addIngredientGroup}
            className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-opacity hover:opacity-80"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--text-muted)"
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Group
          </button>
        </div>

        <div className="space-y-6">
          {draft.ingredients.map((group, gIdx) => (
            <div
              key={group.uid}
              className="border p-4"
              style={{
                backgroundColor: "var(--bg)",
                borderColor: "var(--border)"
              }}
            >
              <div className="mb-3 flex items-center gap-2">
                <input
                  type="text"
                  value={group.group}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      ingredients: prev.ingredients.map((g, gi) =>
                        gi === gIdx ? { ...g, group: e.target.value } : g
                      )
                    }))
                  }
                  placeholder="Section heading (optional, e.g. For the sauce)"
                  aria-label={`Ingredient group ${gIdx + 1} heading`}
                  className="flex-1 border px-3 py-1.5 text-xs font-semibold tracking-wide outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border-strong)",
                    color: "var(--accent)"
                  }}
                />
                {draft.ingredients.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeIngredientGroup(gIdx)}
                    title="Remove ingredient group"
                    aria-label="Remove ingredient group"
                    className="rounded border p-1.5 transition-opacity hover:opacity-75"
                    style={{
                      borderColor: "var(--border)",
                      color: "var(--text-muted)"
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {group.items.map((ing, iIdx) => {
                  const qtyInvalid = ing.qtyText.trim() !== "" && !parseQuantityInput(ing.qtyText).ok;
                  const isLast = iIdx === group.items.length - 1;
                  return (
                    <div
                      key={ing.uid}
                      className="grid grid-cols-[72px_88px_1fr_auto] items-center gap-2 sm:grid-cols-[76px_96px_1.4fr_1fr_auto]"
                    >
                      <input
                        type="text"
                        value={ing.qtyText}
                        onChange={(e) =>
                          updateIngredientItem(gIdx, iIdx, { qtyText: e.target.value })
                        }
                        placeholder="Qty"
                        aria-label="Quantity"
                        className="w-full border px-2 py-1.5 text-xs tabular-nums outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--surface)",
                          borderColor: qtyInvalid ? "var(--exclude-border)" : "var(--border-strong)",
                          color: "var(--text)"
                        }}
                      />
                      <input
                        type="text"
                        value={ing.unit}
                        onChange={(e) => updateIngredientItem(gIdx, iIdx, { unit: e.target.value })}
                        placeholder="Unit"
                        aria-label="Unit"
                        className="w-full border px-2 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--surface)",
                          borderColor: "var(--border-strong)",
                          color: "var(--text)"
                        }}
                      />
                      <input
                        type="text"
                        value={ing.item}
                        onChange={(e) => updateIngredientItem(gIdx, iIdx, { item: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && isLast) {
                            e.preventDefault();
                            addIngredientRow(gIdx);
                          }
                        }}
                        placeholder="Ingredient"
                        aria-label="Ingredient name"
                        className="w-full border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--surface)",
                          borderColor: "var(--border-strong)",
                          color: "var(--text)"
                        }}
                      />
                      <input
                        type="text"
                        value={ing.notes}
                        onChange={(e) => updateIngredientItem(gIdx, iIdx, { notes: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && isLast) {
                            e.preventDefault();
                            addIngredientRow(gIdx);
                          }
                        }}
                        placeholder="Notes (e.g. diced)"
                        aria-label="Ingredient notes"
                        className="col-span-3 w-full border px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)] sm:col-span-1"
                        style={{
                          backgroundColor: "var(--surface)",
                          borderColor: "var(--border-strong)",
                          color: "var(--text-muted)"
                        }}
                      />
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveIngredientRow(gIdx, iIdx, iIdx - 1)}
                          disabled={iIdx === 0}
                          aria-label="Move ingredient up"
                          className="rounded p-1 transition-opacity hover:opacity-75 disabled:opacity-25"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveIngredientRow(gIdx, iIdx, iIdx + 1)}
                          disabled={isLast}
                          aria-label="Move ingredient down"
                          className="rounded p-1 transition-opacity hover:opacity-75 disabled:opacity-25"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeIngredientRow(gIdx, iIdx)}
                          aria-label="Remove ingredient"
                          className="rounded p-1 transition-opacity hover:opacity-75"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => addIngredientRow(gIdx)}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium transition-opacity hover:opacity-75"
                style={{ color: "var(--accent)" }}
              >
                <Plus className="h-3.5 w-3.5" />
                Add ingredient
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Method steps section */}
      <section
        className="mt-8 border p-5 sm:p-6"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)"
        }}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2
            className="text-xs font-semibold tracking-[0.16em] uppercase"
            style={{ color: "var(--text)" }}
          >
            Method
          </h2>
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({
                ...prev,
                steps: [...prev.steps, { uid: createDraftUid("step"), text: "" }]
              }))
            }
            className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-opacity hover:opacity-80"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--text-muted)"
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Step
          </button>
        </div>

        <ol className="space-y-3">
          {draft.steps.map((step, idx) => (
            <li key={step.uid} className="flex items-start gap-3">
              <span
                className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums"
                style={{
                  backgroundColor: "var(--surface-subtle)",
                  color: "var(--text-muted)"
                }}
              >
                {idx + 1}
              </span>
              <div className="flex-1">
                <AutoTextarea
                  value={step.text}
                  onChange={(next) =>
                    setDraft((prev) => ({
                      ...prev,
                      steps: prev.steps.map((s, i) => (i === idx ? { ...s, text: next } : s))
                    }))
                  }
                  placeholder={`Describe step ${idx + 1}...`}
                  ariaLabel={`Method step ${idx + 1}`}
                />
              </div>
              <div className="mt-1 flex flex-col gap-0.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, steps: moveItem(prev.steps, idx, idx - 1) }))
                  }
                  disabled={idx === 0}
                  aria-label="Move step up"
                  className="rounded p-1 transition-opacity hover:opacity-75 disabled:opacity-25"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, steps: moveItem(prev.steps, idx, idx + 1) }))
                  }
                  disabled={idx === draft.steps.length - 1}
                  aria-label="Move step down"
                  className="rounded p-1 transition-opacity hover:opacity-75 disabled:opacity-25"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => {
                      const next = prev.steps.filter((_, i) => i !== idx);
                      return {
                        ...prev,
                        steps: next.length > 0 ? next : [{ uid: createDraftUid("step"), text: "" }]
                      };
                    })
                  }
                  aria-label="Remove step"
                  className="rounded p-1 transition-opacity hover:opacity-75"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Notes section */}
      <section
        className="mt-8 border p-5 sm:p-6"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)"
        }}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2
            className="text-xs font-semibold tracking-[0.16em] uppercase"
            style={{ color: "var(--text)" }}
          >
            Notes
          </h2>
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({
                ...prev,
                notes: [...prev.notes, { uid: createDraftUid("note"), text: "" }]
              }))
            }
            className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-opacity hover:opacity-80"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--text-muted)"
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Note
          </button>
        </div>

        {draft.notes.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-faint)" }}>
            No notes yet. Add storage tips, substitutions, or cooking adjustments.
          </p>
        ) : (
          <div className="space-y-2.5">
            {draft.notes.map((note, idx) => (
              <div key={note.uid} className="flex items-start gap-2">
                <div className="flex-1">
                  <AutoTextarea
                    value={note.text}
                    onChange={(next) =>
                      setDraft((prev) => ({
                        ...prev,
                        notes: prev.notes.map((n, i) => (i === idx ? { ...n, text: next } : n))
                      }))
                    }
                    placeholder="Add a note..."
                    ariaLabel={`Note ${idx + 1}`}
                    rows={1}
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      notes: prev.notes.filter((_, i) => i !== idx)
                    }))
                  }
                  aria-label="Remove note"
                  className="mt-1.5 rounded p-1.5 transition-opacity hover:opacity-75"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </article>
  );
}
