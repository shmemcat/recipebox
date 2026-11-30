import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";

/**
 * Extracts candidate embedded photos from a PDF or DOCX into an output directory.
 * Returns JSON describing extracted image files sorted largest-first (bytes) so
 * the scanner can inspect and pick the main dish photograph.
 *
 * Usage:
 *   node extract-media.mjs "<sourcePath>" "<outDir>"
 */

function parseJpegDimensions(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = buf.readUInt16BE(offset + 2);
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }
    offset += 2 + length;
  }
  return null;
}

function parsePngDimensions(buf) {
  if (buf.length < 24) return null;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function extractPdfJpegs(pdfPath, outDir) {
  const buf = fs.readFileSync(pdfPath);
  const results = [];

  // Scan for embedded JPEG streams (SOI: FF D8 FF ... EOI: FF D9).
  let pos = 0;
  let idx = 0;
  while (pos < buf.length - 4) {
    const start = buf.indexOf(Buffer.from([0xff, 0xd8, 0xff]), pos);
    if (start === -1) break;

    // Walk JPEG markers cleanly to find the true EOI (FF D9).
    let cursor = start + 2;
    let end = -1;
    let valid = true;

    while (cursor + 1 < buf.length) {
      if (buf[cursor] !== 0xff) {
        valid = false;
        break;
      }
      while (cursor < buf.length && buf[cursor] === 0xff) cursor++;
      if (cursor >= buf.length) break;
      const marker = buf[cursor++];

      if (marker === 0xd9) {
        end = cursor;
        break;
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (marker === 0xda) {
        // Start of Scan: entropy-coded data continues until an unescaped FF marker.
        if (cursor + 2 > buf.length) break;
        const sosLen = buf.readUInt16BE(cursor);
        cursor += sosLen;
        while (cursor + 1 < buf.length) {
          if (buf[cursor] === 0xff) {
            const next = buf[cursor + 1];
            if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
              cursor += 2;
              continue;
            }
            if (next === 0xff) {
              cursor++;
              continue;
            }
            break;
          }
          cursor++;
        }
        continue;
      }

      if (cursor + 2 > buf.length) {
        valid = false;
        break;
      }
      const segLen = buf.readUInt16BE(cursor);
      if (segLen < 2 || cursor + segLen > buf.length) {
        valid = false;
        break;
      }
      cursor += segLen;
    }

    if (valid && end > start + 2048) {
      const slice = buf.subarray(start, end);
      const dims = parseJpegDimensions(slice);
      // Skip tiny icons, thumbnails, and decorative strips.
      if (dims && dims.width >= 220 && dims.height >= 220) {
        const aspect = dims.width / dims.height;
        if (aspect >= 0.4 && aspect <= 2.6) {
          idx++;
          const outFile = path.join(outDir, `pdf-img-${String(idx).padStart(2, "0")}.jpg`);
          fs.writeFileSync(outFile, slice);
          results.push({
            path: outFile,
            width: dims.width,
            height: dims.height,
            pixels: dims.width * dims.height,
            bytes: slice.length
          });
        }
      }
      pos = end;
    } else {
      pos = start + 3;
    }
  }

  return results;
}

function extractDocxMedia(docxPath, outDir) {
  // Use PowerShell ZipFile to extract word/media/* cleanly on Windows.
  const ps = `
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($args[0])
    try {
      $i = 0
      foreach ($entry in $zip.Entries) {
        if ($entry.FullName -like 'word/media/*' -and $entry.Length -gt 4096) {
          $ext = [System.IO.Path]::GetExtension($entry.Name).ToLowerInvariant()
          if ($ext -in @('.jpg','.jpeg','.png','.webp')) {
            $i++
            $dest = Join-Path $args[1] ("docx-img-" + $i.ToString("00") + $ext)
            [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest, $true)
            Write-Output $dest
          }
        }
      }
    } finally { $zip.Dispose() }
  `;
  const raw = execFileSync(
    "powershell",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps, docxPath, outDir],
    { encoding: "utf8" }
  );
  const files = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results = [];
  for (const file of files) {
    const buf = fs.readFileSync(file);
    const ext = path.extname(file).toLowerCase();
    const dims = ext === ".png" ? parsePngDimensions(buf) : parseJpegDimensions(buf);
    if (!dims || (dims.width >= 220 && dims.height >= 220)) {
      results.push({
        path: file,
        width: dims?.width ?? null,
        height: dims?.height ?? null,
        pixels: dims ? dims.width * dims.height : buf.length,
        bytes: buf.length
      });
    }
  }
  return results;
}

function main() {
  const [sourcePath, outDir] = process.argv.slice(2);
  if (!sourcePath || !outDir) {
    console.error('Usage: node extract-media.mjs "<sourcePath>" "<outDir>"');
    process.exit(1);
  }
  if (!fs.existsSync(sourcePath)) {
    console.error(`File not found: ${sourcePath}`);
    process.exit(1);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const ext = path.extname(sourcePath).toLowerCase();
  let images = [];
  if (ext === ".pdf") {
    images = extractPdfJpegs(sourcePath, outDir);
  } else if (ext === ".docx") {
    images = extractDocxMedia(sourcePath, outDir);
  }

  images.sort((a, b) => (b.pixels || 0) - (a.pixels || 0) || b.bytes - a.bytes);
  console.log(JSON.stringify({ source: sourcePath, count: images.length, images }, null, 2));
}

main();
