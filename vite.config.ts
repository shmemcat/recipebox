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
