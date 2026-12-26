import type { RecipeDetail, RecipeIndex } from "../types";

export interface ServerRecipeState {
  generated_at: string;
  count: number;
  favorites: Record<string, boolean>;
  to_try: Record<string, boolean>;
}

// Automatically falls back to legacy /library/_cookbook while nuttybox migrates from NFS to Git.
let activeLibraryPrefix = "/library";

function encodeRelPath(relPath: string): string {
  return relPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export function cookbookAssetUrl(relPath: string | null, cacheBust?: string): string | null {
  if (!relPath) return null;
  const base = `${activeLibraryPrefix}/${encodeRelPath(relPath)}`;
  return cacheBust ? `${base}?v=${encodeURIComponent(cacheBust)}` : base;
}

export async function fetchRecipeIndex(bustCache = false): Promise<RecipeIndex> {
  const suffix = bustCache ? `?t=${Date.now()}` : "";
  let res = await fetch(`/library/index.json${suffix}`, { cache: "no-store" });
  if (res.status === 404) {
    res = await fetch(`/library/_cookbook/index.json${suffix}`, { cache: "no-store" });
    if (res.ok) activeLibraryPrefix = "/library/_cookbook";
  } else if (res.ok) {
    activeLibraryPrefix = "/library";
  }
  if (!res.ok) {
    throw new Error(`Could not load cookbook index (${res.status})`);
  }
  return (await res.json()) as RecipeIndex;
}

export async function fetchRecipeDetail(id: string, bustCache = false): Promise<RecipeDetail> {
  const suffix = bustCache ? `?t=${Date.now()}` : "";
  const encodedId = encodeURIComponent(id);
  let res = await fetch(`${activeLibraryPrefix}/recipes/${encodedId}.json${suffix}`, {
    cache: "no-store"
  });
  if (res.status === 404 && activeLibraryPrefix === "/library") {
    res = await fetch(`/library/_cookbook/recipes/${encodedId}.json${suffix}`, {
      cache: "no-store"
    });
    if (res.ok) activeLibraryPrefix = "/library/_cookbook";
  }
  if (!res.ok) {
    throw new Error(`Could not load recipe "${id}" (${res.status})`);
  }
  return (await res.json()) as RecipeDetail;
}

export async function fetchServerState(): Promise<ServerRecipeState | null> {
  try {
    const res = await fetch("/api/state", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as ServerRecipeState;
  } catch {
    return null;
  }
}

export async function triggerServerSync(): Promise<boolean> {
  try {
    const res = await fetch("/api/sync", { method: "POST" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function saveFavorite(id: string, favorite: boolean): Promise<{ ok: boolean; favorite: boolean }> {
  const res = await fetch(`/api/recipes/${encodeURIComponent(id)}/favorite`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ favorite })
  });
  if (!res.ok) {
    throw new Error(`Failed to save favorite (${res.status})`);
  }
  return (await res.json()) as { ok: boolean; favorite: boolean };
}

export async function saveToTry(id: string, active: boolean): Promise<{ ok: boolean; tags: string[] }> {
  const res = await fetch(`/api/recipes/${encodeURIComponent(id)}/to-try`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ active })
  });
  if (!res.ok) {
    throw new Error(`Failed to update To Try (${res.status})`);
  }
  return (await res.json()) as { ok: boolean; tags: string[] };
}

export interface EditableRecipePatch {
  title?: string;
  subtitle?: string;
  category?: string;
  genre?: string;
  tags?: string[];
  prep_minutes?: number | null;
  cook_minutes?: number | null;
  servings?: { amount: number | null; unit: string | null } | null;
  ingredients?: RecipeDetail["ingredients"];
  steps?: string[];
  notes?: string[];
  handwriting_warnings?: string[];
  source_url?: string | null;
}

export async function saveRecipeEdits(
  id: string,
  patch: EditableRecipePatch,
  options?: { commitNow?: boolean; keepalive?: boolean }
): Promise<{ ok: boolean; recipe: RecipeDetail }> {
  const body: Record<string, unknown> = { ...patch };
  if (options?.commitNow) {
    body.commitNow = true;
  }
  const res = await fetch(`/api/recipes/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: options?.keepalive
  });
  if (!res.ok) {
    let detail = `Failed to save recipe (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: string };
      if (errJson.error) detail = errJson.error;
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new Error(detail);
  }
  return (await res.json()) as { ok: boolean; recipe: RecipeDetail };
}
