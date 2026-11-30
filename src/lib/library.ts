import type { RecipeDetail, RecipeIndex } from "../types";

function encodeRelPath(relPath: string): string {
  return relPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export function cookbookAssetUrl(relPath: string | null, cacheBust?: string): string | null {
  if (!relPath) return null;
  const base = `/library/_cookbook/${encodeRelPath(relPath)}`;
  return cacheBust ? `${base}?v=${encodeURIComponent(cacheBust)}` : base;
}

export function originalSourceUrl(sourceFile: string | null): string | null {
  if (!sourceFile) return null;
  return `/library/${encodeRelPath(sourceFile)}`;
}

export async function fetchRecipeIndex(bustCache = false): Promise<RecipeIndex> {
  const suffix = bustCache ? `?t=${Date.now()}` : "";
  const res = await fetch(`/library/_cookbook/index.json${suffix}`, {
    cache: "no-store"
  });
  if (!res.ok) {
    throw new Error(`Could not load cookbook index (${res.status})`);
  }
  return (await res.json()) as RecipeIndex;
}

export async function fetchRecipeDetail(id: string, bustCache = false): Promise<RecipeDetail> {
  const suffix = bustCache ? `?t=${Date.now()}` : "";
  const res = await fetch(`/library/_cookbook/recipes/${encodeURIComponent(id)}.json${suffix}`, {
    cache: "no-store"
  });
  if (!res.ok) {
    throw new Error(`Could not load recipe "${id}" (${res.status})`);
  }
  return (await res.json()) as RecipeDetail;
}
