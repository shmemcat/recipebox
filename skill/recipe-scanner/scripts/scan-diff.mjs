import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DEFAULT_ROOT = "D:\\My Documents\\Recipes";

const DEFAULT_CONFIG = {
  version: 1,
  app_name: "Recipebox",
  ignore_folders: ["_cookbook", "Feezer Meal Guides"],
  supported_extensions: [
    ".docx",
    ".doc",
    ".rtf",
    ".txt",
    ".md",
    ".pdf",
    ".heif",
    ".heic",
    ".jpg",
    ".jpeg",
    ".png",
    ".webp"
  ],
  starter_categories: [
    "Breakfast",
    "Lunch",
    "Dinner",
    "Side",
    "Soup & Salad",
    "Appetizer",
    "Dessert",
    "Baking",
    "Drink",
    "Sauce & Staple"
  ],
  starter_genres: [
    "American",
    "Italian",
    "Mexican",
    "Asian",
    "Thai",
    "Japanese",
    "Korean",
    "Indian",
    "Mediterranean",
    "French",
    "German",
    "Comfort",
    "Cajun",
    "BBQ",
    "Bakery",
    "Seasonal"
  ],
  image_style_prompt:
    "Scandinavian minimalist editorial food photography, 1:1 square framing, dead-center symmetrical composition with the entire plate or bowl centered squarely in the middle of the frame and balanced stone surface margins on all four sides, soft diffused natural daylight, plated on handcrafted matte off-white ceramic stoneware over a calm pale warm stone surface, appetizing natural colors and fresh authentic texture, shallow depth of field, zero clutter, no cropped plate edges, no windows or walls in frame, no text, no watermarks, no hands."
};

function parseArgs(argv) {
  const args = { root: DEFAULT_ROOT, limit: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--root" && argv[i + 1]) {
      args.root = argv[++i];
    } else if (argv[i] === "--limit" && argv[i + 1]) {
      args.limit = Number.parseInt(argv[++i], 10);
    }
  }
  return args;
}

function ensureCookbookDirs(root) {
  const cookbookDir = path.join(root, "_cookbook");
  const dirs = [
    cookbookDir,
    path.join(cookbookDir, "recipes"),
    path.join(cookbookDir, "images"),
    path.join(cookbookDir, "previews")
  ];
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const configPath = path.join(cookbookDir, "config.json");
  if (!fs.existsSync(configPath)) {
    fs.writeFileSync(configPath, JSON.stringify(DEFAULT_CONFIG, null, 2) + "\n", "utf8");
  }
  return {
    cookbookDir,
    config: JSON.parse(fs.readFileSync(configPath, "utf8"))
  };
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return "sha256:" + hash.digest("hex");
}

function toPosixRel(root, fullPath) {
  return path.relative(root, fullPath).split(path.sep).join("/");
}

function slugify(name) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function walkFiles(root, currentDir, ignoreSet, extSet, out = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name.startsWith("~$")) continue;
    // Skip generated/meta index files (like _cookbook or _TikTok_Recipes_Index.md).
    if (entry.name.startsWith("_")) continue;
    const fullPath = path.join(currentDir, entry.name);
    const relPath = toPosixRel(root, fullPath);
    const topFolder = relPath.split("/")[0];

    if (entry.isDirectory()) {
      if (ignoreSet.has(entry.name) || ignoreSet.has(relPath) || ignoreSet.has(topFolder)) {
        continue;
      }
      walkFiles(root, fullPath, ignoreSet, extSet, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (extSet.has(ext)) {
        out.push({ fullPath, relPath, ext, name: entry.name });
      }
    }
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv);
  if (!fs.existsSync(args.root)) {
    console.error(`Recipe root does not exist: ${args.root}`);
    process.exit(1);
  }

  const { cookbookDir, config } = ensureCookbookDirs(args.root);
  const recipesDir = path.join(cookbookDir, "recipes");

  const existingBySource = new Map();
  const missingImages = [];
  const categories = new Set(config.starter_categories || []);
  const genres = new Set(config.starter_genres || []);
  const usedSlugs = new Set();

  for (const file of fs.readdirSync(recipesDir)) {
    if (!file.endsWith(".json")) continue;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(recipesDir, file), "utf8"));
      if (data.id) usedSlugs.add(data.id);
      if (data.category) categories.add(data.category);
      if (data.genre) genres.add(data.genre);
      if (data.id && !data.image) {
        missingImages.push({ id: data.id, title: data.title, subtitle: data.subtitle || "", tags: data.tags || [] });
      }
      if (data.source_file) {
        existingBySource.set(data.source_file, {
          id: data.id,
          title: data.title,
          source_file: data.source_file,
          source_hash: data.source_hash,
          locked_fields: data.locked_fields || []
        });
      }
    } catch {
      // Ignore malformed JSON here; rebuild-index will report it.
    }
  }

  const ignoreSet = new Set(["_cookbook", ...(config.ignore_folders || [])]);
  const ignoreFilesSet = new Set(config.ignore_files || []);
  const extSet = new Set((config.supported_extensions || []).map((e) => e.toLowerCase()));
  const diskFiles = walkFiles(args.root, args.root, ignoreSet, extSet)
    .filter((f) => !ignoreFilesSet.has(f.relPath))
    .sort((a, b) => a.relPath.localeCompare(b.relPath));

  const seenSources = new Set();
  const newFiles = [];
  const modifiedFiles = [];
  let unchangedCount = 0;

  for (const file of diskFiles) {
    seenSources.add(file.relPath);
    const hash = sha256File(file.fullPath);
    const existing = existingBySource.get(file.relPath);
    const baseName = path.basename(file.name, file.ext);
    const suggestedSlug = existing?.id || slugify(baseName);
    const folderSegments = file.relPath.includes("/") ? file.relPath.split("/").slice(0, -1) : [];
    const folderTagMap = {
      "Hello Fresh": "HelloFresh",
      "To Try": "To Try",
      TikTok: "TikTok"
    };
    const folderTags = Array.from(new Set(folderSegments.map((seg) => folderTagMap[seg] || seg)));

    if (!existing) {
      newFiles.push({
        source_file: file.relPath,
        full_path: file.fullPath,
        extension: file.ext,
        source_hash: hash,
        suggested_slug: suggestedSlug,
        folder_tags: folderTags
      });
    } else if (existing.source_hash !== hash) {
      modifiedFiles.push({
        id: existing.id,
        source_file: file.relPath,
        full_path: file.fullPath,
        extension: file.ext,
        old_hash: existing.source_hash,
        source_hash: hash,
        locked_fields: existing.locked_fields,
        folder_tags: folderTags
      });
    } else {
      unchangedCount++;
    }
  }

  const removedRecipes = [];
  for (const [sourceFile, entry] of existingBySource.entries()) {
    if (!seenSources.has(sourceFile)) {
      removedRecipes.push(entry);
    }
  }

  const result = {
    root: args.root,
    total_source_files: diskFiles.length,
    unchanged_count: unchangedCount,
    new_count: newFiles.length,
    modified_count: modifiedFiles.length,
    removed_count: removedRecipes.length,
    missing_images_count: missingImages.length,
    missing_images: args.limit ? missingImages.slice(0, args.limit) : missingImages,
    new_files: args.limit ? newFiles.slice(0, args.limit) : newFiles,
    modified_files: args.limit ? modifiedFiles.slice(0, args.limit) : modifiedFiles,
    removed_recipes: removedRecipes,
    categories: Array.from(categories),
    genres: Array.from(genres),
    image_style_prompt: config.image_style_prompt
  };

  console.log(JSON.stringify(result, null, 2));
}

main();
