import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    "/usr/local/bin/google-chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

export async function launchE2eBrowser(rootDir) {
  const axeScriptPath = path.join(rootDir, "frontend", "node_modules", "axe-core", "axe.min.js");
  if (!fs.existsSync(axeScriptPath)) {
    throw new Error("Execute `npm --prefix frontend install` para disponibilizar axe-core antes do E2E.");
  }
  const axeSource = fs.readFileSync(axeScriptPath, "utf8");

  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    throw new Error("Chrome/Chromium/Edge não encontrado. Defina CHROME_BIN ou instale um navegador para rodar E2E.");
  }

  const req = createRequire(path.join(rootDir, "frontend", "package.json"));
  const { chromium } = req("playwright-core");

  const browser = await chromium.launch({
    executablePath: chromeBin,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-gpu", "--disable-dev-shm-usage"]
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 }
  });
  const page = await context.newPage();

  const errors = [];
  page.on("pageerror", (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const txt = msg.text();
      // Ignora erros de rede esperados quando testamos o modo offline propositalmente.
      if (!txt.includes("ERR_INTERNET_DISCONNECTED") && !txt.includes("Failed to fetch")) {
        errors.push(`console.error: ${txt}`);
      }
    }
  });

  const runAxeAudit = async (screenLabel) => {
    await page.waitForFunction(() => {
      const mainDiv = document.querySelector("main > div");
      return !mainDiv || getComputedStyle(mainDiv).opacity === "1";
    });
    const hasAxe = await page.evaluate(() => Boolean(window.axe));
    if (!hasAxe) {
      await page.addScriptTag({ content: axeSource });
    }
    const result = await page.evaluate(() =>
      window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }
      })
    );
    const blocking = (result.violations || []).filter(
      (v) => v.impact === "critical" || v.impact === "serious"
    );
    if (blocking.length > 0) {
      const details = blocking
        .map(
          (v) =>
            `[${v.impact}] ${v.id}: ${v.help} (${v.nodes
              .slice(0, 3)
              .map((n) => n.target.join(" "))
              .join(", ")})`
        )
        .join("\n  ");
      throw new Error(`Violações de acessibilidade (axe-core) em ${screenLabel}:\n  ${details}`);
    }
    const other = (result.violations || []).filter(
      (v) => v.impact !== "critical" && v.impact !== "serious"
    );
    console.log(`a11y [${screenLabel}]: 0 críticas/sérias (outras: ${other.length})`);
  };

  return { browser, context, page, errors, runAxeAudit };
}
