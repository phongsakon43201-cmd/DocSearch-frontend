import { readdir, readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const dist = resolve("dist");
const scannable = new Set([".html", ".js", ".css", ".svg", ".json", ".woff", ".woff2", ".ttf"]);
const forbiddenHosts = [
  "cdn.tailwindcss.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "unpkg.com",
  "cdn.jsdelivr.net",
];
const requestReference = /(?:src|href|url)\s*\(?\s*["']?https?:\/\/([^\s"')]+)/gi;
const networkCallReference = /(?:fetch|WebSocket|EventSource|sendBeacon|open)\s*\([^)]{0,240}?https?:\/\/([^\s"')]+)/gi;
const localAssetReference = /(?:src|href)\s*=\s*["']([^"']+)|url\(\s*["']?([^\s"')]+)/gi;
const allowedNamespaceHosts = new Set(["www.w3.org"]);

async function filesUnder(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await filesUnder(path));
    else if (scannable.has(extname(entry.name).toLowerCase())) result.push(path);
  }
  return result;
}

let files;
try { files = await filesUnder(dist); }
catch { console.error("Offline check failed: dist/ does not exist. Run npm run build first."); process.exit(1); }
if (!files.some((file) => file.endsWith("index.html"))) {
  console.error("Offline check failed: dist/index.html is missing."); process.exit(1);
}

const findings = [];
const contents = new Map();
for (const file of files) {
  const source = await readFile(file, "utf8");
  contents.set(file, source);
  for (const host of forbiddenHosts) {
    if (source.toLowerCase().includes(host)) findings.push(`${file}: forbidden host ${host}`);
  }
  for (const match of source.matchAll(requestReference)) {
    const rawHost = match[1].split(/[/?#]/, 1)[0].replace(/:\d+$/, "").toLowerCase();
    if (allowedNamespaceHosts.has(rawHost) || rawHost === "localhost" || rawHost === "127.0.0.1") continue;
    findings.push(`${file}: external asset reference to ${rawHost}`);
  }
  for (const match of source.matchAll(networkCallReference)) {
    const rawHost = match[1].split(/[/?#]/, 1)[0].replace(/:\d+$/, "").toLowerCase();
    if (allowedNamespaceHosts.has(rawHost) || rawHost === "localhost" || rawHost === "127.0.0.1") continue;
    findings.push(`${file}: external network API reference to ${rawHost}`);
  }
  for (const match of source.matchAll(localAssetReference)) {
    const reference = match[1] ?? match[2] ?? "";
    if (!reference.startsWith("/assets/")) continue;
    const assetPath = resolve(dist, reference.replace(/^\//, ""));
    try { await readFile(assetPath); }
    catch { findings.push(`${file}: referenced local asset is missing (${reference})`); }
  }
}

const css = [...contents.entries()].filter(([file]) => file.endsWith(".css")).map(([, source]) => source).join("\n");
if (!css.includes("IBM Plex Sans Thai") || !css.includes("IBM Plex Mono")) findings.push("dist CSS: locally bundled IBM Plex fonts are missing");

if (findings.length) {
  console.error(`Offline check failed with ${findings.length} external reference(s):\n${findings.join("\n")}`);
  process.exit(1);
}
console.log(`Offline check passed: scanned ${files.length} built assets (including local fonts); no CDN or external asset URLs found.`);
