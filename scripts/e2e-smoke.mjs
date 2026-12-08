import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchE2eBrowser } from "./e2e/browser.mjs";
import { runAllE2eFlows } from "./e2e/flows.mjs";
import { startProductionServer } from "./e2e/server.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const serverHandle = await startProductionServer(rootDir, 3489);
let browserHandle = null;

try {
  browserHandle = await launchE2eBrowser(rootDir);
  await browserHandle.page.goto(serverHandle.baseUrl, { waitUntil: "domcontentloaded" });

  await runAllE2eFlows(browserHandle.page, browserHandle.context, browserHandle.runAxeAudit);
  assert.equal(browserHandle.errors.length, 0, `Erros JS inesperados no navegador: ${browserHandle.errors.join("; ")}`);

  await serverHandle.shutdownAndAudit();
  console.log("E2E Playwright + Offline/Sync + WCAG 2.1 AA + Integridade SQLite (SIGTERM): OK");
} finally {
  try {
    await browserHandle?.browser.close();
  } catch {}
  serverHandle.cleanup();
}
