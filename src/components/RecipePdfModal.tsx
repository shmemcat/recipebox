import { useEffect, useState } from "react";
import { Image as ImageIcon, Printer, X } from "lucide-react";
import type { RecipeDetail } from "../types";
import { formatDuration, formatQuantity, formatServings, formatUnit } from "../lib/format";

interface RecipePdfModalProps {
  recipe: RecipeDetail;
  effectiveTags: string[];
  scale: number;
  imageUrl: string | null;
  onClose: () => void;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildPrintableHtml(
  recipe: RecipeDetail,
  effectiveTags: string[],
  scale: number,
  absoluteImageUrl: string | null
): string {
  const prep = formatDuration(recipe.prep_minutes);
  const cook = formatDuration(recipe.cook_minutes);
  const totalMinutes =
    recipe.prep_minutes !== null || recipe.cook_minutes !== null
      ? (recipe.prep_minutes || 0) + (recipe.cook_minutes || 0)
      : null;
  const total = formatDuration(totalMinutes);
  const servings = formatServings(recipe.servings, scale);

  const metaParts: Array<[string, string]> = [];
  if (servings) metaParts.push(["Yield", servings]);
  if (prep) metaParts.push(["Prep", prep]);
  if (cook) metaParts.push(["Cook", cook]);
  if (total) metaParts.push(["Total", total]);

  const ingredientsHtml = recipe.ingredients
    .map((group) => {
      const heading = group.group
        ? `<h3 class="group-title">${escapeHtml(group.group)}</h3>`
        : "";
      const items = group.items
        .map((ing) => {
          const qty = formatQuantity(ing.quantity, scale);
          const unit = formatUnit(ing.unit, ing.quantity, scale);
          const amount = [qty, unit].filter(Boolean).join(" ");
          const notes = ing.notes ? ` <span class="muted">(${escapeHtml(ing.notes)})</span>` : "";
          return `<li><span class="checkbox"></span><span>${
            amount ? `<strong>${escapeHtml(amount)}</strong> ` : ""
          }${escapeHtml(ing.item)}${notes}</span></li>`;
        })
        .join("");
      return `<div class="group">${heading}<ul class="ingredients-list">${items}</ul></div>`;
    })
    .join("");

  const stepsHtml = recipe.steps
    .map(
      (step, idx) =>
        `<li><span class="step-num">${idx + 1}</span><span class="step-text">${escapeHtml(step)}</span></li>`
    )
    .join("");

  const notesHtml =
    recipe.notes.length > 0
      ? `<section class="notes"><h2>Notes</h2><ul>${recipe.notes
          .map((n) => `<li>${escapeHtml(n)}</li>`)
          .join("")}</ul></section>`
      : "";

  const tagsHtml =
    effectiveTags.length > 0
      ? `<div class="tags">${effectiveTags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</div>`
      : "";

  const photoHtml = absoluteImageUrl
    ? `<div class="photo-wrap"><img src="${escapeHtml(absoluteImageUrl)}" alt="${escapeHtml(recipe.title)}" /></div>`
    : "";

  const footerParts = ["Recipebox"];
  if (scale !== 1) footerParts.push(`Scaled ${scale}×`);
  if (recipe.source_url) footerParts.push(recipe.source_url);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(recipe.title)}</title>
  <style>
    @page {
      size: auto;
      margin: 0.55in 0.6in;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 0;
      color: #1a1a1a;
      background: #ffffff;
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 10.5pt;
      line-height: 1.48;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      display: flex;
      gap: 20px;
      align-items: flex-start;
      border-bottom: 1.5px solid #1a1a1a;
      padding-bottom: 14px;
      margin-bottom: 16px;
    }
    .header-main {
      flex: 1;
      min-width: 0;
    }
    .kicker {
      font-size: 8.5pt;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #5b7065;
      font-weight: 600;
      margin: 0 0 6px;
    }
    h1 {
      font-family: "Cormorant Garamond", Georgia, "Times New Roman", serif;
      font-size: 25pt;
      line-height: 1.1;
      font-weight: 600;
      margin: 0;
      color: #1a1a1a;
    }
    .subtitle {
      margin: 8px 0 0;
      font-size: 10pt;
      color: #52524e;
    }
    .tags {
      margin-top: 10px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .tag {
      font-size: 8pt;
      border: 1px solid #d0d0c9;
      border-radius: 999px;
      padding: 1px 8px;
      color: #4f4f4a;
    }
    .photo-wrap {
      width: 118px;
      height: 118px;
      flex-shrink: 0;
      overflow: hidden;
      border: 1px solid #e5e5e0;
    }
    .photo-wrap img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      margin-bottom: 18px;
      padding: 8px 12px;
      background: #f6f6f3;
      border: 1px solid #e5e5e0;
    }
    .meta-item {
      display: flex;
      flex-direction: column;
    }
    .meta-label {
      font-size: 7.5pt;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #777770;
    }
    .meta-value {
      font-size: 10pt;
      font-weight: 600;
      color: #1a1a1a;
    }
    .grid {
      display: grid;
      grid-template-columns: 225px 1fr;
      gap: 24px;
      align-items: start;
    }
    h2 {
      font-size: 8.5pt;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      margin: 0 0 10px;
      padding-bottom: 5px;
      border-bottom: 1px solid #d9d9d2;
      color: #1a1a1a;
    }
    .group {
      margin-bottom: 12px;
      break-inside: avoid;
    }
    .group-title {
      font-size: 8pt;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #5b7065;
      margin: 0 0 6px;
    }
    .ingredients-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .ingredients-list li {
      display: flex;
      align-items: flex-start;
      gap: 7px;
      margin-bottom: 5px;
      font-size: 9.5pt;
      line-height: 1.38;
    }
    .checkbox {
      width: 9px;
      height: 9px;
      border: 1px solid #9a9a92;
      border-radius: 1.5px;
      margin-top: 3.5px;
      flex-shrink: 0;
    }
    .muted {
      color: #61615c;
    }
    .steps-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .steps-list li {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin-bottom: 10px;
      break-inside: avoid;
    }
    .step-num {
      width: 20px;
      height: 20px;
      border-radius: 999px;
      background: #ecece7;
      color: #333330;
      font-size: 8.5pt;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .step-text {
      flex: 1;
    }
    .notes {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #e5e5e0;
      break-inside: avoid;
    }
    .notes ul {
      margin: 0;
      padding-left: 16px;
      font-size: 9.5pt;
      color: #4a4a45;
    }
    .notes li {
      margin-bottom: 4px;
    }
    .footer {
      margin-top: 22px;
      padding-top: 8px;
      border-top: 1px solid #e5e5e0;
      font-size: 8pt;
      color: #7d7d76;
      word-break: break-all;
    }
  </style>
</head>
<body>
  <header class="header">
    <div class="header-main">
      <p class="kicker">${escapeHtml(recipe.category)} &middot; ${escapeHtml(recipe.genre)}</p>
      <h1>${escapeHtml(recipe.title)}</h1>
      ${recipe.subtitle ? `<p class="subtitle">${escapeHtml(recipe.subtitle)}</p>` : ""}
      ${tagsHtml}
    </div>
    ${photoHtml}
  </header>

  ${
    metaParts.length > 0
      ? `<div class="meta">${metaParts
          .map(
            ([label, value]) =>
              `<div class="meta-item"><span class="meta-label">${escapeHtml(label)}</span><span class="meta-value">${escapeHtml(value)}</span></div>`
          )
          .join("")}</div>`
      : ""
  }

  <main class="grid">
    <section>
      <h2>Ingredients</h2>
      ${ingredientsHtml}
    </section>
    <section>
      <h2>Method</h2>
      <ol class="steps-list">${stepsHtml}</ol>
      ${notesHtml}
    </section>
  </main>

  <footer class="footer">${escapeHtml(footerParts.join(" · "))}</footer>
</body>
</html>`;
}

export function RecipePdfModal({
  recipe,
  effectiveTags,
  scale,
  imageUrl,
  onClose
}: RecipePdfModalProps) {
  const [includePhoto, setIncludePhoto] = useState(Boolean(imageUrl));
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const totalMinutes =
    recipe.prep_minutes !== null || recipe.cook_minutes !== null
      ? (recipe.prep_minutes || 0) + (recipe.cook_minutes || 0)
      : null;

  const handlePrintPdf = () => {
    setPrinting(true);
    const resolvedPhoto =
      includePhoto && imageUrl ? new URL(imageUrl, window.location.href).href : null;
    const html = buildPrintableHtml(recipe, effectiveTags, scale, resolvedPhoto);

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.setAttribute("aria-hidden", "true");
    document.body.appendChild(iframe);

    const cleanup = () => {
      setPrinting(false);
      window.setTimeout(() => {
        iframe.remove();
      }, 1000);
    };

    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !win) {
      cleanup();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const triggerPrint = () => {
      const prevTitle = document.title;
      document.title = recipe.title;
      win.focus();
      win.print();
      document.title = prevTitle;
      cleanup();
    };

    const img = doc.querySelector("img");
    if (img && !img.complete) {
      let fired = false;
      const done = () => {
        if (fired) return;
        fired = true;
        triggerPrint();
      };
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
      window.setTimeout(done, 2500);
    } else {
      window.setTimeout(triggerPrint, 60);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Printable PDF for ${recipe.title}`}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden border"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border-strong)"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal toolbar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="min-w-0">
            <p className="text-[11px] tracking-[0.14em] uppercase" style={{ color: "var(--text-faint)" }}>
              Formatted Recipe PDF
            </p>
            <p className="truncate text-sm font-medium" style={{ color: "var(--text)" }}>
              {recipe.title}
              {scale !== 1 ? ` · ${scale}× scale` : ""}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {imageUrl && (
              <button
                type="button"
                onClick={() => setIncludePhoto((v) => !v)}
                aria-pressed={includePhoto}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-80"
                style={
                  includePhoto
                    ? {
                        borderColor: "var(--accent)",
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)"
                      }
                    : {
                        borderColor: "var(--border-strong)",
                        color: "var(--text-muted)"
                      }
                }
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {includePhoto ? "Photo On" : "Photo Off"}
              </button>
            )}

            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={printing}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-contrast)"
              }}
            >
              <Printer className="h-3.5 w-3.5" />
              {printing ? "Preparing..." : "Save / Print PDF"}
            </button>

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

        {/* Crisp white paper preview */}
        <div className="flex-1 overflow-auto p-4 sm:p-6" style={{ backgroundColor: "var(--bg)" }}>
          <div className="mx-auto max-w-[740px] border border-[#d8d8d0] bg-white p-6 text-[#1a1a1a] shadow-sm sm:p-9">
            <div className="flex flex-col gap-5 border-b-2 border-[#1a1a1a] pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold tracking-[0.14em] text-[#5b7065] uppercase">
                  {recipe.category} · {recipe.genre}
                </p>
                <h1 className="font-display mt-1.5 text-3xl leading-tight font-semibold text-[#1a1a1a]">
                  {recipe.title}
                </h1>
                {recipe.subtitle && (
                  <p className="mt-2 text-sm leading-relaxed text-[#52524e]">{recipe.subtitle}</p>
                )}
                {effectiveTags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {effectiveTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[#d0d0c9] px-2.5 py-0.5 text-[11px] text-[#4f4f4a]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {includePhoto && imageUrl && (
                <div className="h-28 w-28 shrink-0 overflow-hidden border border-[#e5e5e0] bg-[#f4f4f1]">
                  <img src={imageUrl} alt={recipe.title} className="h-full w-full object-cover" />
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-6 border border-[#e5e5e0] bg-[#f6f6f3] px-4 py-2.5 text-xs">
              {formatServings(recipe.servings, scale) && (
                <div>
                  <span className="block text-[10px] tracking-[0.14em] text-[#777770] uppercase">Yield</span>
                  <span className="font-semibold text-[#1a1a1a]">{formatServings(recipe.servings, scale)}</span>
                </div>
              )}
              {formatDuration(recipe.prep_minutes) && (
                <div>
                  <span className="block text-[10px] tracking-[0.14em] text-[#777770] uppercase">Prep</span>
                  <span className="font-semibold text-[#1a1a1a]">{formatDuration(recipe.prep_minutes)}</span>
                </div>
              )}
              {formatDuration(recipe.cook_minutes) && (
                <div>
                  <span className="block text-[10px] tracking-[0.14em] text-[#777770] uppercase">Cook</span>
                  <span className="font-semibold text-[#1a1a1a]">{formatDuration(recipe.cook_minutes)}</span>
                </div>
              )}
              {formatDuration(totalMinutes) && (
                <div>
                  <span className="block text-[10px] tracking-[0.14em] text-[#777770] uppercase">Total</span>
                  <span className="font-semibold text-[#1a1a1a]">{formatDuration(totalMinutes)}</span>
                </div>
              )}
            </div>

            <div className="mt-6 grid gap-7 sm:grid-cols-[220px_1fr]">
              <section>
                <h2 className="border-b border-[#d9d9d2] pb-1.5 text-[11px] font-semibold tracking-[0.16em] text-[#1a1a1a] uppercase">
                  Ingredients
                </h2>
                <div className="mt-3 space-y-4">
                  {recipe.ingredients.map((group, gIdx) => (
                    <div key={gIdx}>
                      {group.group && (
                        <h3 className="mb-1.5 text-[10px] font-semibold tracking-[0.12em] text-[#5b7065] uppercase">
                          {group.group}
                        </h3>
                      )}
                      <ul className="space-y-1.5 text-xs leading-snug">
                        {group.items.map((ing, iIdx) => {
                          const qty = formatQuantity(ing.quantity, scale);
                          const unit = formatUnit(ing.unit, ing.quantity, scale);
                          const amount = [qty, unit].filter(Boolean).join(" ");
                          return (
                            <li key={iIdx} className="flex items-start gap-2">
                              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-[2px] border border-[#9a9a92]" />
                              <span>
                                {amount && <strong className="mr-1 font-semibold">{amount}</strong>}
                                {ing.item}
                                {ing.notes && <span className="text-[#61615c]"> ({ing.notes})</span>}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h2 className="border-b border-[#d9d9d2] pb-1.5 text-[11px] font-semibold tracking-[0.16em] text-[#1a1a1a] uppercase">
                  Method
                </h2>
                <ol className="mt-3 space-y-3 text-xs leading-relaxed">
                  {recipe.steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ecece7] text-[10px] font-semibold text-[#333330]">
                        {idx + 1}
                      </span>
                      <span className="flex-1 text-[#1a1a1a]">{step}</span>
                    </li>
                  ))}
                </ol>

                {recipe.notes.length > 0 && (
                  <div className="mt-6 border-t border-[#e5e5e0] pt-3">
                    <h2 className="text-[11px] font-semibold tracking-[0.16em] text-[#1a1a1a] uppercase">Notes</h2>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#4a4a45]">
                      {recipe.notes.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
