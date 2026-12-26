import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RecipeDetail } from "../types";
import { formatQuantityForInput, parseQuantityInput } from "./format";
import { saveRecipeEdits, type EditableRecipePatch } from "./library";

export interface IngredientItemDraft {
  uid: string;
  qtyText: string;
  unit: string;
  item: string;
  notes: string;
}

export interface IngredientGroupDraft {
  uid: string;
  group: string;
  items: IngredientItemDraft[];
}

export interface TextItemDraft {
  uid: string;
  text: string;
}

export interface RecipeEditorDraft {
  title: string;
  subtitle: string;
  category: string;
  genre: string;
  tags: string[];
  prepMinutesText: string;
  cookMinutesText: string;
  servingsAmountText: string;
  servingsUnit: string;
  sourceUrl: string;
  ingredients: IngredientGroupDraft[];
  steps: TextItemDraft[];
  notes: TextItemDraft[];
  handwritingWarnings: TextItemDraft[];
}

export type AutosaveStatus = "idle" | "dirty" | "saving" | "saved" | "invalid" | "error";

let nextUid = 1;
export function createDraftUid(prefix: string): string {
  return `${prefix}-${nextUid++}`;
}

export function recipeToDraft(recipe: RecipeDetail): RecipeEditorDraft {
  const ingredientGroups: IngredientGroupDraft[] =
    recipe.ingredients.length > 0
      ? recipe.ingredients.map((g) => ({
          uid: createDraftUid("grp"),
          group: g.group || "",
          items:
            g.items.length > 0
              ? g.items.map((item) => ({
                  uid: createDraftUid("ing"),
                  qtyText: formatQuantityForInput(item.quantity),
                  unit: item.unit || "",
                  item: item.item || "",
                  notes: item.notes || ""
                }))
              : [{ uid: createDraftUid("ing"), qtyText: "", unit: "", item: "", notes: "" }]
        }))
      : [
          {
            uid: createDraftUid("grp"),
            group: "",
            items: [{ uid: createDraftUid("ing"), qtyText: "", unit: "", item: "", notes: "" }]
          }
        ];

  return {
    title: recipe.title || "",
    subtitle: recipe.subtitle || "",
    category: recipe.category || "",
    genre: recipe.genre || "",
    tags: [...recipe.tags],
    prepMinutesText: recipe.prep_minutes !== null ? String(recipe.prep_minutes) : "",
    cookMinutesText: recipe.cook_minutes !== null ? String(recipe.cook_minutes) : "",
    servingsAmountText:
      recipe.servings && recipe.servings.amount !== null
        ? formatQuantityForInput(recipe.servings.amount)
        : "",
    servingsUnit: recipe.servings?.unit || "",
    sourceUrl: recipe.source_url || "",
    ingredients: ingredientGroups,
    steps:
      recipe.steps.length > 0
        ? recipe.steps.map((text) => ({ uid: createDraftUid("step"), text }))
        : [{ uid: createDraftUid("step"), text: "" }],
    notes: recipe.notes.map((text) => ({ uid: createDraftUid("note"), text })),
    handwritingWarnings: recipe.handwriting_warnings.map((text) => ({
      uid: createDraftUid("warn"),
      text
    }))
  };
}

function parseOptionalNonNegInt(raw: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  return { ok: true, value: Number.parseInt(trimmed, 10) };
}

export type SerializedDraftResult =
  | { ok: true; payload: EditableRecipePatch; fingerprint: string }
  | { ok: false; reason: string };

export function serializeDraft(draft: RecipeEditorDraft): SerializedDraftResult {
  const title = draft.title.trim();
  if (!title) return { ok: false, reason: "Title is required" };

  const category = draft.category.trim();
  if (!category) return { ok: false, reason: "Category is required" };

  const genre = draft.genre.trim();
  if (!genre) return { ok: false, reason: "Genre is required" };

  const prep = parseOptionalNonNegInt(draft.prepMinutesText);
  if (!prep.ok) return { ok: false, reason: "Prep minutes must be a whole number" };

  const cook = parseOptionalNonNegInt(draft.cookMinutesText);
  if (!cook.ok) return { ok: false, reason: "Cook minutes must be a whole number" };

  const servingsAmount = parseQuantityInput(draft.servingsAmountText);
  if (!servingsAmount.ok) return { ok: false, reason: "Servings amount must be a number" };

  const servingsUnit = draft.servingsUnit.trim() || null;
  const servings =
    servingsAmount.value !== null || servingsUnit !== null
      ? { amount: servingsAmount.value, unit: servingsUnit || "servings" }
      : null;

  const ingredients: RecipeDetail["ingredients"] = [];
  for (const group of draft.ingredients) {
    const items: RecipeDetail["ingredients"][number]["items"] = [];
    for (const row of group.items) {
      const qtyText = row.qtyText.trim();
      const unit = row.unit.trim();
      const item = row.item.trim();
      const notes = row.notes.trim();

      // Omit completely blank draft rows so adding a row doesn't trigger validation errors.
      if (!qtyText && !unit && !item && !notes) continue;

      if (!item) {
        return { ok: false, reason: "Finish or clear the blank ingredient name" };
      }

      const parsedQty = parseQuantityInput(qtyText);
      if (!parsedQty.ok) {
        return { ok: false, reason: `Invalid quantity "${qtyText}"` };
      }

      items.push({
        quantity: parsedQty.value,
        unit: unit || null,
        item,
        notes: notes || null
      });
    }
    if (items.length > 0) {
      ingredients.push({
        group: group.group.trim() || null,
        items
      });
    }
  }

  const steps = draft.steps.map((s) => s.text.trim()).filter(Boolean);
  const notes = draft.notes.map((n) => n.text.trim()).filter(Boolean);
  const handwriting_warnings = draft.handwritingWarnings.map((w) => w.text.trim()).filter(Boolean);
  const tags = Array.from(new Set(draft.tags.map((t) => t.trim()).filter(Boolean)));
  const source_url = draft.sourceUrl.trim() || null;

  const payload: EditableRecipePatch = {
    title,
    subtitle: draft.subtitle.trim(),
    category,
    genre,
    tags,
    prep_minutes: prep.value,
    cook_minutes: cook.value,
    servings,
    ingredients,
    steps,
    notes,
    handwriting_warnings,
    source_url
  };

  return { ok: true, payload, fingerprint: JSON.stringify(payload) };
}

interface UseRecipeAutosaveOptions {
  recipe: RecipeDetail;
  onSaved: (updated: RecipeDetail) => void;
  debounceMs?: number;
}

export function useRecipeAutosave({
  recipe,
  onSaved,
  debounceMs = 1200
}: UseRecipeAutosaveOptions) {
  const initialRecipeRef = useRef<RecipeDetail>(recipe);
  const initialDraft = useMemo(() => recipeToDraft(recipe), [recipe.id]);
  const initialSerialized = useMemo(() => serializeDraft(initialDraft), [initialDraft]);

  const [draft, setDraft] = useState<RecipeEditorDraft>(initialDraft);
  const [status, setStatus] = useState<AutosaveStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasEditedInSession, setHasEditedInSession] = useState(false);

  const lastSavedFingerprintRef = useRef<string>(
    initialSerialized.ok ? initialSerialized.fingerprint : ""
  );
  const latestSerializedRef = useRef<SerializedDraftResult>(initialSerialized);
  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const pendingFollowUpRef = useRef(false);
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  const serialized = useMemo(() => serializeDraft(draft), [draft]);
  latestSerializedRef.current = serialized;

  const isDirty = serialized.ok
    ? serialized.fingerprint !== lastSavedFingerprintRef.current
    : true;

  const initialFingerprint = initialSerialized.ok ? initialSerialized.fingerprint : "";
  const canRevert = serialized.ok
    ? serialized.fingerprint !== initialFingerprint
    : true;

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const executeSave = useCallback(
    async (options?: { commitNow?: boolean }): Promise<boolean> => {
      const current = latestSerializedRef.current;
      if (!current.ok) {
        setStatus("invalid");
        return false;
      }

      const needsDataSave = current.fingerprint !== lastSavedFingerprintRef.current;
      if (!needsDataSave) {
        if (options?.commitNow && hasEditedInSession) {
          try {
            await saveRecipeEdits(recipe.id, {}, { commitNow: true });
          } catch {
            // Disk write already succeeded; 15s server timer will still commit.
          }
        }
        return true;
      }

      if (inFlightRef.current) {
        pendingFollowUpRef.current = true;
        await inFlightRef.current;
        if (pendingFollowUpRef.current) {
          pendingFollowUpRef.current = false;
          return executeSave(options);
        }
        return true;
      }

      const targetFingerprint = current.fingerprint;
      const targetPayload = current.payload;

      setStatus("saving");
      setErrorMessage(null);

      const promise = saveRecipeEdits(recipe.id, targetPayload, {
        commitNow: options?.commitNow
      })
        .then((res) => {
          lastSavedFingerprintRef.current = targetFingerprint;
          setHasEditedInSession(true);
          onSavedRef.current(res.recipe);
          const latest = latestSerializedRef.current;
          if (!latest.ok) {
            setStatus("invalid");
          } else if (latest.fingerprint === targetFingerprint) {
            setStatus("saved");
          } else {
            setStatus("dirty");
          }
          return true;
        })
        .catch((err) => {
          setStatus("error");
          setErrorMessage(err instanceof Error ? err.message : "Failed to save");
          return false;
        })
        .finally(() => {
          inFlightRef.current = null;
        });

      inFlightRef.current = promise;
      const ok = await promise;

      if (ok && pendingFollowUpRef.current) {
        pendingFollowUpRef.current = false;
        return executeSave(options);
      }
      return ok;
    },
    [hasEditedInSession, recipe.id]
  );

  // Schedule debounced autosave whenever the draft changes.
  useEffect(() => {
    clearTimer();

    if (!serialized.ok) {
      setStatus("invalid");
      return;
    }

    if (serialized.fingerprint === lastSavedFingerprintRef.current) {
      if (status === "dirty" || status === "invalid") {
        setStatus(hasEditedInSession ? "saved" : "idle");
      }
      return;
    }

    setStatus("dirty");
    setErrorMessage(null);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void executeSave();
    }, debounceMs);

    return clearTimer;
  }, [serialized, debounceMs, executeSave, hasEditedInSession, status]);

  // Flush unsaved changes on tab hide / close so edits aren't lost.
  useEffect(() => {
    const flushOnLeave = () => {
      const current = latestSerializedRef.current;
      if (current.ok && current.fingerprint !== lastSavedFingerprintRef.current) {
        void saveRecipeEdits(recipe.id, current.payload, {
          commitNow: true,
          keepalive: true
        }).catch(() => undefined);
      }
    };
    window.addEventListener("pagehide", flushOnLeave);
    window.addEventListener("beforeunload", flushOnLeave);
    return () => {
      window.removeEventListener("pagehide", flushOnLeave);
      window.removeEventListener("beforeunload", flushOnLeave);
    };
  }, [recipe.id]);

  const saveNow = useCallback(
    async (options?: { commitNow?: boolean }): Promise<boolean> => {
      clearTimer();
      return executeSave(options);
    },
    [executeSave]
  );

  const revertToInitial = useCallback(async (): Promise<void> => {
    clearTimer();
    const restored = recipeToDraft(initialRecipeRef.current);
    const restoredSer = serializeDraft(restored);
    setDraft(restored);
    latestSerializedRef.current = restoredSer;
    if (restoredSer.ok && restoredSer.fingerprint !== lastSavedFingerprintRef.current) {
      await executeSave({ commitNow: false });
    } else {
      setStatus("idle");
      setErrorMessage(null);
    }
  }, [executeSave]);

  return {
    draft,
    setDraft,
    status,
    isDirty,
    canRevert,
    invalidReason: serialized.ok ? null : serialized.reason,
    errorMessage,
    saveNow,
    revertToInitial
  };
}
