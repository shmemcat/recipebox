import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { CookbookStore, isValidSlug } from "./server/library";

const DEFAULT_LIBRARY_DIR =
  process.env.RECIPEBOX_LIBRARY_DIR || "D:\\My Documents\\Code\\recipebox-data";

const MIME_TYPES: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png"
};

function readBody(req: any): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk: Buffer) => {
      body += chunk.toString("utf8");
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

/**
 * Mirrors nuttybox's Caddy /library/* and /api/* routes during local development
 * against the local Git cookbook checkout.
 */
function localLibraryPlugin(): Plugin {
  const rootDir = path.resolve(DEFAULT_LIBRARY_DIR);
  const store = new CookbookStore(rootDir);

  const middleware = async (req: any, res: any, next: any) => {
    const rawUrl: string = req.url || "";
    const pathname = rawUrl.split("?")[0];

    if (pathname === "/api/state" && req.method === "GET") {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(store.getState()));
      return;
    }

    if (pathname === "/api/sync" && req.method === "POST") {
      const state = store.getState();
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ ok: true, count: state.count, generated_at: state.generated_at }));
      return;
    }

    const favMatch = pathname.match(/^\/api\/recipes\/([^/]+)\/favorite$/);
    if (favMatch && req.method === "POST") {
      const slug = decodeURIComponent(favMatch[1]);
      if (!isValidSlug(slug)) {
        res.statusCode = 400;
        res.end("Invalid recipe id");
        return;
      }
      try {
        const parsed = JSON.parse((await readBody(req)) || "{}");
        const result = store.setFavorite(slug, Boolean(parsed.favorite));
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ ok: true, id: result.id, favorite: result.favorite }));
      } catch (err) {
        res.statusCode = 500;
        res.end(err instanceof Error ? err.message : "Failed to update favorite");
      }
      return;
    }

    const tagMatch = pathname.match(/^\/api\/recipes\/([^/]+)\/to-try$/);
    if (tagMatch && req.method === "POST") {
      const slug = decodeURIComponent(tagMatch[1]);
      if (!isValidSlug(slug)) {
        res.statusCode = 400;
        res.end("Invalid recipe id");
        return;
      }
      try {
        const parsed = JSON.parse((await readBody(req)) || "{}");
        const result = store.setToTry(slug, Boolean(parsed.active));
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ ok: true, id: result.id, tags: result.tags }));
      } catch (err) {
        res.statusCode = 500;
        res.end(err instanceof Error ? err.message : "Failed to update tag");
      }
      return;
    }

    const recipeMatch = pathname.match(/^\/api\/recipes\/([^/]+)$/);
    if (recipeMatch && req.method === "PUT") {
      const slug = decodeURIComponent(recipeMatch[1]);
      if (!isValidSlug(slug)) {
        res.statusCode = 400;
        res.end("Invalid recipe id");
        return;
      }
      try {
        const parsed = JSON.parse((await readBody(req)) || "{}");
        const { commitNow: _ignored, ...patch } = parsed;
        const recipe =
          Object.keys(patch).length > 0
            ? store.updateRecipe(slug, patch)
            : store.readRecipe(slug);
        if (!recipe) {
          res.statusCode = 404;
          res.end("Recipe not found");
          return;
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ ok: true, recipe }));
      } catch (err) {
        res.statusCode = 500;
        res.end(err instanceof Error ? err.message : "Failed to update recipe");
      }
      return;
    }

    if (!pathname.startsWith("/library/")) return next();

    const rel = pathname.slice("/library/".length);
    let decoded: string;
    try {
      decoded = decodeURIComponent(rel);
    } catch {
      res.statusCode = 400;
      res.end("Bad path");
      return;
    }

    // Never expose .git or dotfiles.
    if (decoded.split("/").some((segment) => segment.startsWith("."))) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    const fullPath = path.resolve(rootDir, decoded);
    if (!fullPath.startsWith(rootDir + path.sep)) {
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
