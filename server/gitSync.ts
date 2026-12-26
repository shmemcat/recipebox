import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { CookbookStore } from "./library.js";

const execFileAsync = promisify(execFile);

export interface GitSyncOptions {
  libraryDir: string;
  remoteUrl?: string;
  branch?: string;
  tokenFile?: string;
  token?: string;
  authorName?: string;
  authorEmail?: string;
  debounceMs?: number;
  autoCommit?: boolean;
  store: CookbookStore;
}

export interface GitSyncStatus {
  enabled: boolean;
  hasRemote: boolean;
  branch: string;
  head: string | null;
  dirty: boolean;
  pendingNotes: number;
  lastSyncAt: string | null;
  lastCommitAt: string | null;
  lastError: string | null;
}

export class GitSyncManager {
  private readonly libraryDir: string;
  private readonly remoteUrl: string | undefined;
  private readonly branch: string;
  private readonly tokenFile: string | undefined;
  private readonly inlineToken: string | undefined;
  private readonly authorName: string;
  private readonly authorEmail: string;
  private readonly debounceMs: number;
  private readonly autoCommit: boolean;
  private readonly store: CookbookStore;

  private queue: Promise<unknown> = Promise.resolve();
  private flushTimer: NodeJS.Timeout | null = null;
  private pendingNotes: string[] = [];

  private head: string | null = null;
  private lastSyncAt: string | null = null;
  private lastCommitAt: string | null = null;
  private lastError: string | null = null;

  constructor(options: GitSyncOptions) {
    this.libraryDir = path.resolve(options.libraryDir);
    this.remoteUrl = options.remoteUrl?.trim() || undefined;
    this.branch = options.branch?.trim() || "main";
    this.tokenFile = options.tokenFile?.trim() || undefined;
    this.inlineToken = options.token?.trim() || undefined;
    this.authorName = options.authorName?.trim() || "Recipebox";
    this.authorEmail = options.authorEmail?.trim() || "recipebox@nuttynet";
    this.debounceMs = options.debounceMs ?? 2000;
    this.autoCommit = options.autoCommit ?? true;
    this.store = options.store;
  }

  enqueue<T>(task: () => Promise<T> | T): Promise<T> {
    const next = this.queue.then(() => task());
    // Keep queue alive even when an individual task rejects.
    this.queue = next.catch(() => undefined);
    return next;
  }

  private readAuthToken(): string | null {
    if (this.inlineToken) return this.inlineToken;
    if (this.tokenFile && fs.existsSync(this.tokenFile)) {
      const token = fs.readFileSync(this.tokenFile, "utf8").trim();
      return token || null;
    }
    return null;
  }

  private gitEnv(withAuth = false): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_AUTHOR_NAME: this.authorName,
      GIT_AUTHOR_EMAIL: this.authorEmail,
      GIT_COMMITTER_NAME: this.authorName,
      GIT_COMMITTER_EMAIL: this.authorEmail
    };

    if (withAuth && this.remoteUrl && /^https?:\/\//i.test(this.remoteUrl)) {
      const token = this.readAuthToken();
      if (token) {
        const basic = Buffer.from(`recipebox:${token}`, "utf8").toString("base64");
        env.GIT_CONFIG_COUNT = "1";
        env.GIT_CONFIG_KEY_0 = "http.extraHeader";
        env.GIT_CONFIG_VALUE_0 = `Authorization: Basic ${basic}`;
      }
    }

    return env;
  }

  private async git(args: string[], options?: { cwd?: string; auth?: boolean }): Promise<string> {
    const cwd = options?.cwd ?? this.libraryDir;
    const { stdout } = await execFileAsync("git", args, {
      cwd,
      env: this.gitEnv(options?.auth),
      maxBuffer: 10 * 1024 * 1024
    });
    return stdout.trim();
  }

  private isGitRepo(): boolean {
    return fs.existsSync(path.join(this.libraryDir, ".git"));
  }

  async init(): Promise<void> {
    await this.enqueue(async () => {
      fs.mkdirSync(this.libraryDir, { recursive: true });

      if (!this.isGitRepo() && this.remoteUrl) {
        const existingEntries = fs.readdirSync(this.libraryDir).filter((f) => f !== ".sync.lock");
        if (existingEntries.length === 0) {
          console.error(`recipebox-api: cloning cookbook from ${this.remoteUrl} (${this.branch})`);
          await this.git(["clone", "--branch", this.branch, "--single-branch", this.remoteUrl, "."], {
            cwd: this.libraryDir,
            auth: true
          });
        } else {
          await this.git(["init", "-b", this.branch]);
          await this.git(["remote", "add", "origin", this.remoteUrl]);
          await this.git(["fetch", "origin", this.branch], { auth: true });
          await this.git(["reset", "--hard", `origin/${this.branch}`]);
        }
      }

      if (this.isGitRepo()) {
        // Ensure local repo settings avoid line-ending churn and GPG prompts in automated commits.
        await this.git(["config", "user.name", this.authorName]);
        await this.git(["config", "user.email", this.authorEmail]);
        await this.git(["config", "commit.gpgsign", "false"]);
        if (this.remoteUrl) {
          const remotes = await this.git(["remote"]);
          if (remotes.split(/\r?\n/).includes("origin")) {
            await this.git(["remote", "set-url", "origin", this.remoteUrl]);
          } else {
            await this.git(["remote", "add", "origin", this.remoteUrl]);
          }
        }
        await this.syncLocked();
      }
    });
  }

  scheduleCommit(
    note: string,
    options?: boolean | { immediate?: boolean; debounceMs?: number }
  ): void {
    if (!this.autoCommit || !this.isGitRepo()) return;
    this.pendingNotes.push(note);

    const immediate = typeof options === "boolean" ? options : Boolean(options?.immediate);
    const delayMs =
      typeof options === "object" && options.debounceMs !== undefined
        ? options.debounceMs
        : this.debounceMs;

    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    if (immediate || delayMs <= 0) {
      void this.flush();
      return;
    }

    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, delayMs);
  }

  async flush(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    await this.enqueue(async () => {
      await this.commitAndPushLocked();
    });
  }

  async sync(): Promise<GitSyncStatus> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    await this.enqueue(async () => {
      await this.commitAndPushLocked();
      await this.syncLocked();
    });
    return this.getStatus();
  }

  private async refreshHeadLocked(): Promise<void> {
    if (!this.isGitRepo()) {
      this.head = null;
      return;
    }
    try {
      this.head = await this.git(["rev-parse", "HEAD"]);
    } catch {
      this.head = null;
    }
  }

  private async isDirtyLocked(): Promise<boolean> {
    if (!this.isGitRepo()) return false;
    const status = await this.git(["status", "--porcelain"]);
    return status.length > 0;
  }

  private buildCommitMessage(notes: string[]): string {
    const unique = Array.from(new Set(notes));
    if (unique.length === 0) return "update cookbook";
    if (unique.length === 1) return unique[0];
    return `update cookbook (${unique.length} changes)\n\n${unique.map((n) => `- ${n}`).join("\n")}`;
  }

  private async commitAndPushLocked(): Promise<void> {
    if (!this.autoCommit || !this.isGitRepo()) return;

    const notes = this.pendingNotes.splice(0);
    const dirty = await this.isDirtyLocked();

    if (dirty) {
      try {
        await this.git(["add", "recipes", "index.json"]);
        const staged = await this.git(["diff", "--cached", "--name-only"]);
        if (staged.length > 0) {
          const message = this.buildCommitMessage(notes);
          await this.git(["commit", "-m", message]);
          this.lastCommitAt = new Date().toISOString();
          await this.refreshHeadLocked();
        }
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : String(err);
        console.error("recipebox-api: git commit failed:", this.lastError);
        return;
      }
    }

    if (this.remoteUrl) {
      await this.pushWithRebaseLocked();
    }
  }

  private async pullRebaseLocked(): Promise<void> {
    if (!this.remoteUrl || !this.isGitRepo()) return;

    await this.git(["fetch", "--quiet", "origin", this.branch], { auth: true });
    let remoteHead = "";
    try {
      remoteHead = await this.git(["rev-parse", "--verify", `origin/${this.branch}`]);
    } catch {
      return;
    }

    await this.refreshHeadLocked();
    if (this.head === remoteHead) {
      this.lastSyncAt = new Date().toISOString();
      this.lastError = null;
      return;
    }

    try {
      await this.git(["rebase", `origin/${this.branch}`]);
    } catch {
      // If only generated index.json conflicted, rebuild it deterministically and continue rebase.
      try {
        const unmerged = (await this.git(["diff", "--name-only", "--diff-filter=U"]))
          .split(/\r?\n/)
          .filter(Boolean);
        if (unmerged.length === 1 && unmerged[0] === "index.json") {
          this.store.rebuildIndex();
          await this.git(["add", "index.json"]);
          await this.git(["rebase", "--continue"]);
        } else {
          await this.git(["rebase", "--abort"]).catch(() => undefined);
          throw new Error(`Rebase conflict in: ${unmerged.join(", ") || "unknown files"}`);
        }
      } catch (innerErr) {
        await this.git(["rebase", "--abort"]).catch(() => undefined);
        throw innerErr;
      }
    }

    await this.refreshHeadLocked();
    this.lastSyncAt = new Date().toISOString();
    this.lastError = null;
  }

  private async pushWithRebaseLocked(): Promise<void> {
    if (!this.remoteUrl || !this.isGitRepo()) return;

    try {
      await this.git(["push", "origin", `HEAD:${this.branch}`], { auth: true });
      this.lastSyncAt = new Date().toISOString();
      this.lastError = null;
      await this.refreshHeadLocked();
      return;
    } catch {
      // Remote likely advanced (e.g. from /recipe-scanner); fetch, rebase, and retry once.
    }

    try {
      await this.pullRebaseLocked();
      await this.git(["push", "origin", `HEAD:${this.branch}`], { auth: true });
      this.lastSyncAt = new Date().toISOString();
      this.lastError = null;
      await this.refreshHeadLocked();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      console.error("recipebox-api: git push failed:", this.lastError);
    }
  }

  private async syncLocked(): Promise<void> {
    if (!this.isGitRepo()) return;
    if (!this.remoteUrl) {
      await this.refreshHeadLocked();
      return;
    }
    try {
      await this.pullRebaseLocked();
      // If we have local commits ahead of origin, push them now.
      const ahead = await this.git(["rev-list", "--count", `origin/${this.branch}..HEAD`]).catch(() => "0");
      if (Number.parseInt(ahead, 10) > 0) {
        await this.git(["push", "origin", `HEAD:${this.branch}`], { auth: true });
      }
      this.lastSyncAt = new Date().toISOString();
      this.lastError = null;
      await this.refreshHeadLocked();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      console.error("recipebox-api: git sync failed:", this.lastError);
    }
  }

  async getStatus(): Promise<GitSyncStatus> {
    let dirty = false;
    if (this.isGitRepo()) {
      try {
        dirty = await this.isDirtyLocked();
      } catch {
        dirty = false;
      }
    }
    return {
      enabled: this.isGitRepo(),
      hasRemote: Boolean(this.remoteUrl),
      branch: this.branch,
      head: this.head,
      dirty,
      pendingNotes: this.pendingNotes.length,
      lastSyncAt: this.lastSyncAt,
      lastCommitAt: this.lastCommitAt,
      lastError: this.lastError
    };
  }
}
