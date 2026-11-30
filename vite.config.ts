import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const DEFAULT_RECIPES_DIR = process.env.RECIPES_DIR || "D:\\My Documents\\Recipes";

const MIME_TYPES: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".doc": "application/msword",
  ".rtf": "application/rtf",
  ".heif": "image/heif",
  ".heic": "image/heic"
};

/**
 * Mirrors nuttybox's Caddy /library/* route during local development by serving
 * the read-only Recipes folder directly from disk.
 */
function localLibraryPlugin(): Plugin {
  const rootDir = path.resolve(DEFAULT_RECIPES_DIR);

  const middleware = (req: any, res: any, next: any) => {
    const rawUrl: string = req.url || "";

    // Optional local-dev endpoint so toggling Favorites on PC persists directly into _cookbook/.
    const favMatch = rawUrl.match(/^\/api\/recipes\/([^/?]+)\/favorite$/);
    if (favMatch && req.method === "POST") {
      const slug = decodeURIComponent(favMatch[1]);
      if (!/^[a-z0-9-]+$/i.test(slug)) {
        res.statusCode = 400;
        res.end("Invalid recipe id");
        return;
      }
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString("utf8");
      });
      req.on("end", () => {
        try {
          const parsed = JSON.parse(body || "{}");
          const favorite = Boolean(parsed.favorite);
          const recipePath = path.join(rootDir, "_cookbook", "recipes", `${slug}.json`);
          const indexPath = path.join(rootDir, "_cookbook", "index.json");
          if (!fs.existsSync(recipePath)) {
            res.statusCode = 404;
            res.end("Recipe not found");
            return;
          }
          const recipe = JSON.parse(fs.readFileSync(recipePath, "utf8"));
          recipe.favorite = favorite;
          fs.writeFileSync(recipePath, JSON.stringify(recipe, null, 2) + "\n", "utf8");

          if (fs.existsSync(indexPath)) {
            const indexData = JSON.parse(fs.readFileSync(indexPath, "utf8"));
            if (Array.isArray(indexData.recipes)) {
              for (const entry of indexData.recipes) {
                if (entry.id === slug) entry.favorite = favorite;
              }
              indexData.generated_at = new Date().toISOString();
              fs.writeFileSync(indexPath, JSON.stringify(indexData, null, 2) + "\n", "utf8");
            }
          }

          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: true, id: slug, favorite }));
        } catch (err) {
          res.statusCode = 500;
          res.end(err instanceof Error ? err.message : "Failed to update favorite");
        }
      });
      return;
    }

    // Optional local-dev endpoint so removing/restoring "To Try" on PC persists directly into _cookbook/.
    const tagMatch = rawUrl.match(/^\/api\/recipes\/([^/?]+)\/to-try$/);
    if (tagMatch && req.method === "POST") {
      const slug = decodeURIComponent(tagMatch[1]);
      if (!/^[a-z0-9-]+$/i.test(slug)) {
        res.statusCode = 400;
        res.end("Invalid recipe id");
        return;
      }
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString("utf8");
      });
      req.on("end", () => {
        try {
          const parsed = JSON.parse(body || "{}");
          const active = Boolean(parsed.active);
          const recipePath = path.join(rootDir, "_cookbook", "recipes", `${slug}.json`);
          const indexPath = path.join(rootDir, "_cookbook", "index.json");
          if (!fs.existsSync(recipePath)) {
            res.statusCode = 404;
            res.end("Recipe not found");
            return;
          }
          const recipe = JSON.parse(fs.readFileSync(recipePath, "utf8"));
          const currentTags: string[] = Array.isArray(recipe.tags) ? recipe.tags : [];
          const nextTags = active
            ? Array.from(new Set(["To Try", ...currentTags]))
            : currentTags.filter((t) => t !== "To Try");
          recipe.tags = nextTags;
          const locked: string[] = Array.isArray(recipe.locked_fields) ? recipe.locked_fields : [];
          if (!locked.includes("tags")) locked.push("tags");
          recipe.locked_fields = locked;
          fs.writeFileSync(recipePath, JSON.stringify(recipe, null, 2) + "\n", "utf8");

          if (fs.existsSync(indexPath)) {
            const indexData = JSON.parse(fs.readFileSync(indexPath, "utf8"));
            if (Array.isArray(indexData.recipes)) {
              for (const entry of indexData.recipes) {
                if (entry.id === slug) entry.tags = nextTags;
              }
              indexData.generated_at = new Date().toISOString();
              fs.writeFileSync(indexPath, JSON.stringify(indexData, null, 2) + "\n", "utf8");
            }
          }

          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ ok: true, id: slug, tags: nextTags }));
        } catch (err) {
          res.statusCode = 500;
          res.end(err instanceof Error ? err.message : "Failed to update tag");
        }
      });
      return;
    }

    if (!rawUrl.startsWith("/library/")) return next();

    const pathname = rawUrl.split("?")[0].slice("/library/".length);
    let decoded: string;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      res.statusCode = 400;
      res.end("Bad path");
      return;
    }

    const fullPath = path.resolve(rootDir, decoded);
    if (!fullPath.startsWith(rootDir + path.sep) && fullPath !== rootDir) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }

    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    res.setHeader("Cache-Control", ext === ".json" ? "no-store" : "public, max-age=3600");
    fs.createReadStream(fullPath).pipe(res);
  };

  return {
    name: "recipebox-local-library",
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    }
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localLibraryPlugin()],
  server: {
    port: 5173,
    host: true
  }
});
