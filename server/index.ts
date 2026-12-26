import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { GitSyncManager } from "./gitSync.js";
import { CookbookStore, isValidSlug, NotFoundError, ValidationError } from "./library.js";

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number.parseInt(process.env.PORT || "4175", 10);
const LIBRARY_DIR = process.env.RECIPEBOX_LIBRARY_DIR || "D:\\My Documents\\Code\\recipebox-data";
const GIT_REMOTE = process.env.RECIPEBOX_GIT_REMOTE || "";
const GIT_BRANCH = process.env.RECIPEBOX_GIT_BRANCH || "main";
const CREDENTIALS_DIR = process.env.CREDENTIALS_DIRECTORY || "";
const GIT_TOKEN_FILE =
  process.env.RECIPEBOX_GIT_TOKEN_FILE ||
  (CREDENTIALS_DIR ? path.join(CREDENTIALS_DIR, "forgejo_token") : "");
const GIT_TOKEN = process.env.RECIPEBOX_GIT_TOKEN || "";
const GIT_AUTHOR_NAME = process.env.RECIPEBOX_GIT_AUTHOR_NAME || "Recipebox";
const GIT_AUTHOR_EMAIL = process.env.RECIPEBOX_GIT_AUTHOR_EMAIL || "recipebox@nuttynet";
const GIT_DEBOUNCE_MS = Number.parseInt(process.env.RECIPEBOX_GIT_DEBOUNCE_MS || "2000", 10);
const EDIT_GIT_DEBOUNCE_MS = Number.parseInt(process.env.RECIPEBOX_EDIT_GIT_DEBOUNCE_MS || "15000", 10);
const GIT_AUTOCOMMIT = process.env.RECIPEBOX_GIT_AUTOCOMMIT !== "0";
const SYNC_INTERVAL_MS = Number.parseInt(process.env.RECIPEBOX_SYNC_INTERVAL_MS || "120000", 10);
const SERVE_LIBRARY = process.env.SERVE_LIBRARY === "1";

const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB

const MIME_TYPES: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png"
};

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(payload);
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        reject(new ValidationError("Request body too large"));
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          reject(new ValidationError("Expected a JSON object"));
          return;
        }
        resolve(parsed as Record<string, unknown>);
      } catch {
        reject(new ValidationError("Invalid JSON body"));
      }
    });

    req.on("error", reject);
  });
}

function serveLibraryFile(libraryDir: string, pathname: string, res: http.ServerResponse): void {
  const rel = pathname.slice("/library/".length);
  let decoded: string;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    res.writeHead(400);
    res.end("Bad path");
    return;
  }

  // Never expose Git internals or hidden dotfiles.
  const segments = decoded.split("/").filter(Boolean);
  if (segments.some((s) => s.startsWith("."))) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const rootDir = path.resolve(libraryDir);
  const fullPath = path.resolve(rootDir, decoded);
  if (!fullPath.startsWith(rootDir + path.sep)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Cache-Control": ext === ".json" ? "no-cache" : "public, max-age=86400"
  });
  fs.createReadStream(fullPath).pipe(res);
}

async function main(): Promise<void> {
  const store = new CookbookStore(LIBRARY_DIR);
  const gitSync = new GitSyncManager({
    libraryDir: LIBRARY_DIR,
    remoteUrl: GIT_REMOTE || undefined,
    branch: GIT_BRANCH,
    tokenFile: GIT_TOKEN_FILE || undefined,
    token: GIT_TOKEN || undefined,
    authorName: GIT_AUTHOR_NAME,
    authorEmail: GIT_AUTHOR_EMAIL,
    debounceMs: Number.isFinite(GIT_DEBOUNCE_MS) ? GIT_DEBOUNCE_MS : 2000,
    autoCommit: GIT_AUTOCOMMIT,
    store
  });

  await gitSync.init();

  const server = http.createServer(async (req, res) => {
    const method = req.method || "GET";
    const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    const pathname = url.pathname;

    try {
      if (method === "GET" && pathname === "/api/health") {
        const state = store.getState();
        const git = await gitSync.getStatus();
        sendJson(res, 200, { ok: true, recipes: state.count, generated_at: state.generated_at, git });
        return;
      }

      if (method === "GET" && pathname === "/api/state") {
        const state = await gitSync.enqueue(() => store.getState());
        sendJson(res, 200, state);
        return;
      }

      if (method === "POST" && pathname === "/api/sync") {
        const git = await gitSync.sync();
        const state = await gitSync.enqueue(() => store.getState());
        sendJson(res, 200, { ok: true, count: state.count, generated_at: state.generated_at, git });
        return;
      }

      const favMatch = pathname.match(/^\/api\/recipes\/([^/]+)\/favorite$/);
      if (favMatch && method === "POST") {
        const slug = decodeURIComponent(favMatch[1]);
        if (!isValidSlug(slug)) {
          sendJson(res, 400, { error: "Invalid recipe id" });
          return;
        }
        const body = await readJsonBody(req);
        if (typeof body.favorite !== "boolean") {
          sendJson(res, 400, { error: "Missing boolean favorite field" });
          return;
        }
        const result = await gitSync.enqueue(() => store.setFavorite(slug, body.favorite as boolean));
        if (result.changed) {
          gitSync.scheduleCommit(`${result.favorite ? "favorite" : "unfavorite"}: ${slug}`);
        }
        sendJson(res, 200, { ok: true, id: result.id, favorite: result.favorite });
        return;
      }

      const toTryMatch = pathname.match(/^\/api\/recipes\/([^/]+)\/to-try$/);
      if (toTryMatch && method === "POST") {
        const slug = decodeURIComponent(toTryMatch[1]);
        if (!isValidSlug(slug)) {
          sendJson(res, 400, { error: "Invalid recipe id" });
          return;
        }
        const body = await readJsonBody(req);
        if (typeof body.active !== "boolean") {
          sendJson(res, 400, { error: "Missing boolean active field" });
          return;
        }
        const result = await gitSync.enqueue(() => store.setToTry(slug, body.active as boolean));
        if (result.changed) {
          gitSync.scheduleCommit(`${body.active ? "restore to-try" : "mark tried"}: ${slug}`);
        }
        sendJson(res, 200, { ok: true, id: result.id, tags: result.tags });
        return;
      }

      const recipeMatch = pathname.match(/^\/api\/recipes\/([^/]+)$/);
      if (recipeMatch && method === "PUT") {
        const slug = decodeURIComponent(recipeMatch[1]);
        if (!isValidSlug(slug)) {
          sendJson(res, 400, { error: "Invalid recipe id" });
          return;
        }
        const body = await readJsonBody(req);
        const commitNow = body.commitNow === true;
        const { commitNow: _ignored, ...patch } = body;
        const hasEditableFields = Object.keys(patch).length > 0;

        let recipe = await gitSync.enqueue(() => {
          if (hasEditableFields) {
            return store.updateRecipe(slug, patch);
          }
          const existing = store.readRecipe(slug);
          if (!existing) throw new NotFoundError(`Recipe not found: ${slug}`);
          return existing;
        });

        if (hasEditableFields) {
          gitSync.scheduleCommit(`edit: ${slug}`, {
            immediate: commitNow,
            debounceMs: Number.isFinite(EDIT_GIT_DEBOUNCE_MS) ? EDIT_GIT_DEBOUNCE_MS : 15000
          });
        } else if (commitNow) {
          void gitSync.flush();
        }
        sendJson(res, 200, { ok: true, recipe });
        return;
      }

      if (SERVE_LIBRARY && method === "GET" && pathname.startsWith("/library/")) {
        serveLibraryFile(LIBRARY_DIR, pathname, res);
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (err instanceof NotFoundError || err instanceof ValidationError) {
        sendJson(res, err.status, { error: err.message });
        return;
      }
      console.error("recipebox-api error:", err);
      sendJson(res, 500, { error: err instanceof Error ? err.message : "Internal server error" });
    }
  });

  let syncTimer: NodeJS.Timeout | null = null;
  if (GIT_REMOTE && Number.isFinite(SYNC_INTERVAL_MS) && SYNC_INTERVAL_MS >= 10000) {
    syncTimer = setInterval(() => {
      void gitSync.sync();
    }, SYNC_INTERVAL_MS);
    syncTimer.unref();
  }

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.error(`recipebox-api: received ${signal}, flushing pending git commits`);
    if (syncTimer) clearInterval(syncTimer);
    server.close();
    try {
      await gitSync.flush();
    } finally {
      process.exit(0);
    }
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  server.listen(PORT, HOST, () => {
    console.error(`recipebox-api listening on http://${HOST}:${PORT} (library: ${path.resolve(LIBRARY_DIR)})`);
  });
}

void main().catch((err) => {
  console.error("recipebox-api fatal startup error:", err);
  process.exit(1);
});
