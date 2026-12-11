import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";

const previewUrl = process.env.DOCSEARCH_PREVIEW_URL ?? "http://127.0.0.1:8080/";
const response = await fetch(previewUrl);
if (!response.ok) throw new Error(`Preview returned HTTP ${response.status}.`);
const csp = response.headers.get("content-security-policy") ?? "";
const requiredCsp = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' data: blob:", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'"];
for (const directive of requiredCsp) if (!csp.includes(directive)) throw new Error(`Production CSP is missing: ${directive}`);
for (const [header, expected] of [["x-content-type-options", "nosniff"], ["x-frame-options", "DENY"], ["referrer-policy", "strict-origin-when-cross-origin"]]) {
  if (response.headers.get(header)?.toLowerCase() !== expected.toLowerCase()) throw new Error(`Production security header ${header} is missing or incorrect.`);
}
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
  for (let attempt = 0; attempt < 200; attempt += 1) {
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
  const cspViolations = [];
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
    if (message.method === "Log.entryAdded" && /content security policy|csp violation|refused to (?:load|apply|execute)/i.test(message.params.entry.text ?? "")) cspViolations.push(message.params.entry.text);
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      const text = message.params.args?.map((arg) => arg.value ?? arg.description ?? "").join(" ") ?? "";
      if (/content security policy|csp violation|refused to (?:load|apply|execute)/i.test(text)) cspViolations.push(text);
    }
  });
  function send(method, params = {}) {
    const id = ++nextId;
    socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolveMessage, reject) => pending.set(id, { resolve: resolveMessage, reject }));
  }
  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text ?? "Browser evaluation failed.");
    return result.result.value;
  }

  await send("Page.enable");
  await send("Network.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Page.navigate", { url: previewUrl });
  for (let attempt = 0; attempt < 100 && !pageLoaded; attempt += 1) await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
  const page = await send("Runtime.evaluate", { expression: "JSON.stringify({ title: document.title, ready: document.readyState, app: Boolean(document.querySelector('#root')?.children.length), resources: performance.getEntriesByType('resource').map((item) => item.name) })", returnByValue: true });
  const result = JSON.parse(page.result.value);
  if (!result.app) throw new Error("Production preview did not mount the application.");

  await evaluate("document.querySelector('#auth-email')?.focus()");
  await send("Input.insertText", { text: "browser-smoke@example.test" });
  await evaluate("document.querySelector('#auth-password')?.focus()");
  await send("Input.insertText", { text: "OfflineDemo123!" });
  await evaluate("document.querySelector('form button[type=submit]')?.click()");
  let workspaceReady = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    workspaceReady = await evaluate("Boolean(document.querySelector('.workspace-layout'))");
    if (workspaceReady) break;
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  if (!workspaceReady) throw new Error("Mock login did not open the workspace.");
  await evaluate("[...document.querySelectorAll('button')].find((button) => button.textContent.includes('Show an example answer'))?.click()");
  let richMockReady = false;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    richMockReady = await evaluate("Boolean(document.querySelector('.a2ui-table') && document.querySelector('.a2ui-card-block') && document.querySelector('.a2ui-chart') && document.querySelector('.a2ui-diagram') && document.querySelector('.reference-sidebar-item'))");
    if (richMockReady) break;
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  if (!richMockReady) {
    const mockDiagnostic = await evaluate("JSON.stringify({ buttons: [...document.querySelectorAll('button')].map((button) => button.textContent.trim()), body: document.body.innerText.slice(-900) })");
    throw new Error(`Mock query did not render all A2UI block types and citations: ${mockDiagnostic}`);
  }
  let chartInitialized = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    chartInitialized = await evaluate("Boolean(document.querySelector('.a2ui-chart-canvas canvas'))");
    if (chartInitialized) break;
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  if (!chartInitialized) throw new Error("ECharts did not initialize from the offline bundle.");
  await evaluate("document.querySelector('button[aria-label=\"Expand results table\"]')?.click()");
  const fullscreenTableOpened = await evaluate("Boolean(document.querySelector('.a2ui-fullscreen-backdrop')?.open)");
  if (!fullscreenTableOpened) throw new Error("A2UI table did not open its fullscreen dialog.");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  await send("Emulation.setDeviceMetricsOverride", { width: 375, height: 667, deviceScaleFactor: 1, mobile: true });
  await new Promise((resolveWait) => setTimeout(resolveWait, 150));
  const closedByDefault = await evaluate("document.querySelector('#open-references-button')?.getAttribute('aria-expanded') === 'false' && !document.querySelector('.reference-dialog')?.open");
  if (!closedByDefault) throw new Error("Mobile references drawer was not collapsed by default.");
  await evaluate("document.querySelector('#open-references-button')?.click()");
  const openedDrawer = await evaluate("Boolean(document.querySelector('.reference-dialog')?.open)");
  if (!openedDrawer) throw new Error("Mobile references drawer did not open as a native modal.");
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 10, y: 400 });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 10, y: 400, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 10, y: 400, button: "left", clickCount: 1 });
  await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  const closedWithBackdrop = await evaluate("!document.querySelector('.reference-dialog')?.open");
  if (!closedWithBackdrop) throw new Error("Mobile references drawer did not close when its backdrop was clicked.");
  await evaluate("document.querySelector('#open-references-button')?.click()");
  if (!(await evaluate("Boolean(document.querySelector('.reference-dialog')?.open)"))) throw new Error("Mobile references drawer did not reopen after backdrop close.");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  const closedWithEscape = await evaluate("!document.querySelector('.reference-dialog')?.open");
  if (!closedWithEscape) throw new Error("Mobile references drawer did not close with Escape.");

  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await evaluate("document.querySelector('button[aria-label=\"Open storage\"]')?.click()");
  let storageReady = false;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    storageReady = await evaluate("Boolean(document.querySelector('button[aria-label^=\"Delete \"]'))");
    if (storageReady) break;
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  if (!storageReady) throw new Error("Mock storage did not render a deletable document.");
  const deleteButton = JSON.parse(await evaluate("JSON.stringify((() => { const rect = document.querySelector('button[aria-label^=\"Delete \"]').getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; })())"));
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: deleteButton.x, y: deleteButton.y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: deleteButton.x, y: deleteButton.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: deleteButton.x, y: deleteButton.y, button: "left", clickCount: 1 });
  const confirmOpened = await evaluate("Boolean(document.querySelector('.confirm-dialog')?.open)");
  const initialFocusSet = await evaluate("document.activeElement?.textContent?.trim() === 'Cancel'");
  if (!confirmOpened || !initialFocusSet) throw new Error("Storage delete confirmation did not open with initial focus on Cancel.");
  for (let tab = 0; tab < 8; tab += 1) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    const focusState = await evaluate("JSON.stringify({ dialogOpen: document.querySelector('.confirm-dialog')?.open, active: document.activeElement?.outerHTML?.slice(0, 180), inside: document.querySelector('.confirm-dialog')?.contains(document.activeElement) })");
    if (JSON.parse(focusState).inside !== true) throw new Error(`Storage confirmation allowed keyboard focus to leave its modal dialog: ${focusState}`);
  }
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  const confirmState = await evaluate("JSON.stringify({ open: document.querySelector('.confirm-dialog')?.open, activeLabel: document.activeElement?.getAttribute('aria-label'), activeText: document.activeElement?.textContent?.trim(), triggerExists: Boolean(document.querySelector('button[aria-label^=\"Delete \"]')) })");
  const confirmClosedAndRestored = await evaluate("!document.querySelector('.confirm-dialog')?.open && document.activeElement?.matches('button[aria-label^=\"Delete \"]')");
  if (!confirmClosedAndRestored) throw new Error(`Storage confirmation Escape did not close and restore focus to the delete trigger: ${confirmState}`);

  await evaluate("document.querySelector('button[aria-label=\"Log out\"]')?.click()");
  let loggedOut = false;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    loggedOut = await evaluate("Boolean(document.querySelector('#auth-email')) && sessionStorage.getItem('docsearch.access_token') === null");
    if (loggedOut) break;
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  if (!loggedOut) throw new Error("Mock logout did not return to Login and clear sessionStorage.");

  if (externalRequests.length) throw new Error(`Browser made ${externalRequests.length} external request(s):\n${externalRequests.join("\n")}`);
  if (cspViolations.length) throw new Error(`Browser reported ${cspViolations.length} CSP violation(s):\n${cspViolations.join("\n")}`);
  console.log(`Browser production smoke passed: ${result.resources.length} page resources loaded; all five A2UI types and references rendered; mobile reference drawer default/Escape/backdrop passed; storage confirmation initial focus/trap/Escape restoration passed; logout returned to Login and cleared sessionStorage; external requests: 0; CSP violations: 0.`);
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
