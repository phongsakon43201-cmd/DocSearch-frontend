import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";

const previewUrl = process.env.DOCSEARCH_PREVIEW_URL ?? "http://127.0.0.1:4173/";
const candidates = [
  process.env.CHROME_BIN,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
].filter(Boolean);
const browser = candidates.find((candidate) => existsSync(candidate));
if (!browser) {
  console.error("Browser offline check could not find Chrome/Edge. Set CHROME_BIN and retry.");
  process.exit(1);
}

async function freePort() {
  const server = createServer();
  await new Promise((resolveListen, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolveListen));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not allocate a local debugging port.");
  await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return address.port;
}

async function waitForJson(url, child) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`Browser exited with code ${child.exitCode}.`);
    try { return await (await fetch(url)).json(); } catch { await new Promise((resolveWait) => setTimeout(resolveWait, 100)); }
  }
  throw new Error("Timed out waiting for local browser debugging endpoint.");
}

const port = await freePort();
const profile = await mkdtemp(join(tmpdir(), "docsearch-offline-browser-"));
const safeTempPrefix = resolve(tmpdir(), "docsearch-offline-browser-");
const child = spawn(browser, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--disable-component-update", "--disable-sync",
  `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "about:blank",
], { windowsHide: true, stdio: "ignore" });

let socket;
try {
  await waitForJson(`http://127.0.0.1:${port}/json/version`, child);
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(previewUrl)}`, { method: "PUT" })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => { socket.addEventListener("open", resolveOpen, { once: true }); socket.addEventListener("error", reject, { once: true }); });

  let nextId = 0;
  const pending = new Map();
  const externalRequests = [];
  let pageLoaded = false;
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id !== undefined) {
      const callbacks = pending.get(message.id);
      if (callbacks) { pending.delete(message.id); message.error ? callbacks.reject(new Error(message.error.message)) : callbacks.resolve(message.result); }
    }
    if (message.method === "Page.loadEventFired") pageLoaded = true;
    if (message.method === "Network.requestWillBeSent" && /^https?:/.test(message.params.request.url)) {
      const requestUrl = new URL(message.params.request.url);
      if (!new Set(["localhost", "127.0.0.1", "[::1]"]).has(requestUrl.hostname)) externalRequests.push(message.params.request.url);
    }
  });
  function send(method, params = {}) {
    const id = ++nextId;
    socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolveMessage, reject) => pending.set(id, { resolve: resolveMessage, reject }));
  }

  await send("Page.enable");
  await send("Network.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: previewUrl });
  for (let attempt = 0; attempt < 100 && !pageLoaded; attempt += 1) await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
  const page = await send("Runtime.evaluate", { expression: "JSON.stringify({ title: document.title, ready: document.readyState, app: Boolean(document.querySelector('#root')?.children.length), resources: performance.getEntriesByType('resource').map((item) => item.name) })", returnByValue: true });
  const result = JSON.parse(page.result.value);
  if (!result.app) throw new Error("Production preview did not mount the application.");
  if (externalRequests.length) throw new Error(`Browser made ${externalRequests.length} external request(s):\n${externalRequests.join("\n")}`);
  console.log(`Browser offline check passed: ${result.resources.length} page resources loaded; external requests: 0; app mounted: ${result.app}.`);
} finally {
  socket?.close();
  if (process.platform === "win32" && child.pid) {
    await new Promise((resolveStop) => {
      const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
      killer.once("exit", resolveStop);
      killer.once("error", resolveStop);
    });
  } else {
    child.kill();
  }
  await new Promise((resolveExit) => {
    if (child.exitCode !== null) return resolveExit();
    child.once("exit", resolveExit);
    setTimeout(resolveExit, 3000).unref();
  });
  if (profile.startsWith(safeTempPrefix)) {
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
}
