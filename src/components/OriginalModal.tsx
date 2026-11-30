import { useEffect, useState } from "react";
import { Download, ExternalLink, FileText, X } from "lucide-react";
import type { RecipeDetail } from "../types";
import { cookbookAssetUrl, originalSourceUrl } from "../lib/library";

interface OriginalModalProps {
  recipe: RecipeDetail;
  onClose: () => void;
}

export function OriginalModal({ recipe, onClose }: OriginalModalProps) {
  const sourceUrl = originalSourceUrl(recipe.source_file);
  const previewUrl = cookbookAssetUrl(recipe.preview_file);
  const format = (recipe.source_format || "").toLowerCase();
  const isImage = Boolean(previewUrl) || ["jpg", "jpeg", "png", "webp"].includes(format);
  const isPdf = format === "pdf";
  const isText = ["txt", "md"].includes(format);

  const [textContent, setTextContent] = useState<string | null>(null);
  const [textError, setTextError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!isText || !sourceUrl) return;
    let cancelled = false;
    fetch(sourceUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((txt) => {
        if (!cancelled) setTextContent(txt);
      })
      .catch((err) => {
        if (!cancelled) setTextError(err instanceof Error ? err.message : "Failed to load text");
      });
    return () => {
      cancelled = true;
    };
  }, [isText, sourceUrl]);

  const displayImageUrl = previewUrl || sourceUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Original source for ${recipe.title}`}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden border"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border-strong)"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between gap-4 border-b px-5 py-3.5"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="min-w-0">
            <p className="text-[11px] tracking-[0.14em] uppercase" style={{ color: "var(--text-faint)" }}>
              Original File
            </p>
            <p className="truncate text-sm font-medium" style={{ color: "var(--text)" }}>
              {recipe.source_file || "Unknown source"}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {sourceUrl && (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-80"
                style={{
                  borderColor: "var(--border-strong)",
                  color: "var(--text)"
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Raw
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="flex h-8 w-8 items-center justify-center rounded-full border transition-opacity hover:opacity-75"
              style={{
                borderColor: "var(--border)",
                color: "var(--text-muted)"
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5" style={{ backgroundColor: "var(--bg)" }}>
          {isImage && displayImageUrl && (
            <img
              src={displayImageUrl}
              alt={`Original recipe: ${recipe.title}`}
              className="mx-auto max-h-[74vh] w-auto border object-contain"
              style={{ borderColor: "var(--border)" }}
            />
          )}

          {isPdf && sourceUrl && (
            <iframe
              src={sourceUrl}
              title={`Original PDF: ${recipe.title}`}
              className="h-[74vh] w-full border bg-white"
              style={{ borderColor: "var(--border)" }}
            />
          )}

          {isText && (
            <pre
              className="mx-auto max-w-2xl overflow-x-auto border p-5 font-mono text-sm leading-relaxed whitespace-pre-wrap"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
                color: "var(--text)"
              }}
            >
              {textError ? `Could not load file: ${textError}` : textContent ?? "Loading original text..."}
            </pre>
          )}

          {!isImage && !isPdf && !isText && (
            <div
              className="mx-auto flex max-w-md flex-col items-center gap-4 border px-6 py-10 text-center"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)"
              }}
            >
              <FileText className="h-10 w-10" style={{ color: "var(--accent)" }} />
              <div>
                <p className="text-sm font-medium" style={{ color: "var(--text)" }}>
                  {recipe.source_file}
                </p>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                  Browsers cannot preview Word documents inline, so you can download the untouched original file directly.
                </p>
              </div>
              {sourceUrl && (
                <a
                  href={sourceUrl}
                  download
                  className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-contrast)"
                  }}
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Original
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
