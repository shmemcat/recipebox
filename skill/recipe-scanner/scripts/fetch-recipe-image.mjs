import fs from "node:fs";
import path from "node:path";

/**
 * Fetches a recipe's hero dish photo from its source webpage using:
 *   1. schema.org/Recipe JSON-LD `image`
 *   2. OpenGraph `og:image` / `twitter:image` meta tags
 *
 * Usage:
 *   node fetch-recipe-image.mjs "<recipeUrl>" "<outputFileWithoutExt>"
 */

function pickBestImageUrl(imageField) {
  if (!imageField) return null;
  if (typeof imageField === "string") return imageField;
  if (Array.isArray(imageField)) {
    // Prefer largest object or last/highest-res string in schema.org arrays.
    const objects = imageField.filter((x) => x && typeof x === "object" && x.url);
    if (objects.length > 0) {
      objects.sort((a, b) => (Number(b.width) || 0) - (Number(a.width) || 0));
      return objects[0].url;
    }
    const strings = imageField.filter((x) => typeof x === "string");
    if (strings.length > 0) return strings[0];
  }
  if (typeof imageField === "object" && typeof imageField.url === "string") {
    return imageField.url;
  }
  return null;
}

function findRecipeNode(json) {
  if (!json || typeof json !== "object") return null;
  if (Array.isArray(json)) {
    for (const item of json) {
      const found = findRecipeNode(item);
      if (found) return found;
    }
    return null;
  }
  const type = json["@type"];
  if (type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))) {
    return json;
  }
  if (Array.isArray(json["@graph"])) {
    return findRecipeNode(json["@graph"]);
  }
  return null;
}

function extractImageFromHtml(html, pageUrl) {
  // 1. JSON-LD schema.org/Recipe
  const ldRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = ldRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const recipe = findRecipeNode(parsed);
      const url = pickBestImageUrl(recipe?.image);
      if (url) return { url: new URL(url, pageUrl).toString(), via: "json-ld" };
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  // 2. OpenGraph / Twitter meta tags
  const metaPatterns = [
    /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
    /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i
  ];
  for (const regex of metaPatterns) {
    const m = html.match(regex);
    if (m?.[1]) {
      return { url: new URL(m[1], pageUrl).toString(), via: "meta-og" };
    }
  }

  return null;
}

async function main() {
  const [pageUrl, outBase] = process.argv.slice(2);
  if (!pageUrl || !outBase) {
    console.error('Usage: node fetch-recipe-image.mjs "<recipeUrl>" "<outBase>"');
    process.exit(1);
  }

  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
  };

  let html;
  try {
    const res = await fetch(pageUrl, { headers, redirect: "follow", signal: AbortSignal.timeout(12000) });
    if (!res.ok) {
      console.log(JSON.stringify({ ok: false, reason: `HTTP ${res.status}`, page_url: pageUrl }));
      process.exit(0);
    }
    html = await res.text();
  } catch (err) {
    console.log(JSON.stringify({ ok: false, reason: err.message, page_url: pageUrl }));
    process.exit(0);
  }

  const found = extractImageFromHtml(html, pageUrl);
  if (!found) {
    console.log(JSON.stringify({ ok: false, reason: "No recipe image found in page metadata", page_url: pageUrl }));
    process.exit(0);
  }

  try {
    const imgRes = await fetch(found.url, {
      headers: { "User-Agent": headers["User-Agent"], Referer: pageUrl },
      redirect: "follow",
      signal: AbortSignal.timeout(15000)
    });
    if (!imgRes.ok) {
      console.log(JSON.stringify({ ok: false, reason: `Image HTTP ${imgRes.status}`, image_url: found.url }));
      process.exit(0);
    }
    const contentType = (imgRes.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("image/")) {
      console.log(JSON.stringify({ ok: false, reason: `Non-image content-type: ${contentType}`, image_url: found.url }));
      process.exit(0);
    }
    const ext = contentType.includes("png")
      ? ".png"
      : contentType.includes("webp")
        ? ".webp"
        : ".jpg";

    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length < 8192) {
      console.log(JSON.stringify({ ok: false, reason: `Image too small (${buf.length} bytes)`, image_url: found.url }));
      process.exit(0);
    }

    const outPath = `${outBase}${ext}`;
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, buf);
    console.log(
      JSON.stringify({
        ok: true,
        path: outPath,
        bytes: buf.length,
        via: found.via,
        image_url: found.url
      })
    );
  } catch (err) {
    console.log(JSON.stringify({ ok: false, reason: err.message, image_url: found.url }));
    process.exit(0);
  }
}

main();
