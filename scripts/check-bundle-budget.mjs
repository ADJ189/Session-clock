// Enforces gzip size budgets for built assets, precache manifest, and WASM crates.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const distDir = path.resolve(process.cwd(), "dist");
const assetsDir = path.join(distDir, "assets");
const strict = process.argv.includes("--strict");

const BUDGETS = {
  // Generous initial ceilings during transition; tighten after M3 lazy scene packs.
  maxEntryJsGzipBytes: strict ? 190 * 1024 : 400 * 1024,
  maxCssGzipBytes: strict ? 45 * 1024 : 80 * 1024,
  maxPrecacheRawBytes: strict ? 380 * 1024 : 3_000 * 1024,
  maxWasmGzipBytes: 80 * 1024,
};

function gzipSize(filePath) {
  const buf = fs.readFileSync(filePath);
  return { raw: buf.length, gzip: zlib.gzipSync(buf, { level: 9 }).length };
}

function fmt(bytes) {
  return `${(bytes / 1024).toFixed(1)} kB`;
}

if (!fs.existsSync(distDir)) {
  console.error("dist/ not found. Run npm run build first.");
  process.exit(1);
}

const errors = [];
const files = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];

const jsFiles = files
  .filter((f) => f.endsWith(".js"))
  .map((f) => ({ name: f, ...gzipSize(path.join(assetsDir, f)) }))
  .sort((a, b) => b.gzip - a.gzip);

const cssFiles = files
  .filter((f) => f.endsWith(".css"))
  .map((f) => ({ name: f, ...gzipSize(path.join(assetsDir, f)) }))
  .sort((a, b) => b.gzip - a.gzip);

const wasmFiles = files
  .filter((f) => f.endsWith(".wasm"))
  .map((f) => ({ name: f, ...gzipSize(path.join(assetsDir, f)) }));

console.log("Bundle budget report:");
if (jsFiles.length) {
  const top = jsFiles[0];
  console.log(`  Largest JS:  ${top.name} — ${fmt(top.raw)} raw / ${fmt(top.gzip)} gzip (limit ${fmt(BUDGETS.maxEntryJsGzipBytes)})`);
  if (top.gzip > BUDGETS.maxEntryJsGzipBytes) {
    errors.push(`Largest JS chunk ${top.name} (${fmt(top.gzip)} gzip) exceeds ${fmt(BUDGETS.maxEntryJsGzipBytes)}`);
  }
}
if (cssFiles.length) {
  const totalCssGzip = cssFiles.reduce((s, f) => s + f.gzip, 0);
  const totalCssRaw = cssFiles.reduce((s, f) => s + f.raw, 0);
  console.log(`  Total CSS:   ${fmt(totalCssRaw)} raw / ${fmt(totalCssGzip)} gzip (limit ${fmt(BUDGETS.maxCssGzipBytes)})`);
  if (totalCssGzip > BUDGETS.maxCssGzipBytes) {
    errors.push(`Total CSS (${fmt(totalCssGzip)} gzip) exceeds ${fmt(BUDGETS.maxCssGzipBytes)}`);
  }
}
for (const w of wasmFiles) {
  console.log(`  WASM:        ${w.name} — ${fmt(w.raw)} raw / ${fmt(w.gzip)} gzip (limit ${fmt(BUDGETS.maxWasmGzipBytes)})`);
  if (w.gzip > BUDGETS.maxWasmGzipBytes) {
    errors.push(`WASM ${w.name} (${fmt(w.gzip)} gzip) exceeds ${fmt(BUDGETS.maxWasmGzipBytes)}`);
  }
}

const manifestPath = path.join(distDir, "precache-manifest.json");
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const precacheBytes = (manifest.files || []).reduce((sum, rel) => {
    const p = path.join(distDir, rel.replace(/^\//, ""));
    return sum + (fs.existsSync(p) ? fs.statSync(p).size : 0);
  }, 0);
  console.log(`  Precache:    ${manifest.files?.length ?? 0} files — ${fmt(precacheBytes)} raw (limit ${fmt(BUDGETS.maxPrecacheRawBytes)})`);
  if (precacheBytes > BUDGETS.maxPrecacheRawBytes) {
    errors.push(`Precache payload (${fmt(precacheBytes)}) exceeds ${fmt(BUDGETS.maxPrecacheRawBytes)}`);
  }
}

if (errors.length > 0) {
  console.error("Bundle budget violations:");
  for (const e of errors) console.error("  -", e);
  process.exit(1);
}
console.log("✓ Bundle budgets passed.");
