import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverEntry = path.join(rootDir, "backend", "dist", "server.js");
const axeScriptPath = path.join(rootDir, "frontend", "node_modules", "axe-core", "axe.min.js");
if (!fs.existsSync(serverEntry)) {
  console.error("Execute `npm run build` antes de rodar o teste E2E.");
  process.exit(1);
}
if (!fs.existsSync(axeScriptPath)) {
  console.error("Execute `npm --prefix frontend install` para disponibilizar axe-core antes do E2E.");
  process.exit(1);
}
const axeSource = fs.readFileSync(axeScriptPath, "utf8");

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

const chromeBin = findChromeBinary();
if (!chromeBin) {
  console.error("Chrome/Chromium/Edge não encontrado. Defina CHROME_BIN ou instale um navegador para rodar E2E.");
  process.exit(1);
}

class CdpClient {
  #ws;
  #id = 0;
  #pending = new Map();
  errors = [];

  constructor(wsUrl) {
    this.#ws = new WebSocket(wsUrl);
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.#ws.addEventListener("open", () => resolve(), { once: true });
      this.#ws.addEventListener("error", (err) => reject(err), { once: true });
    });
    this.#ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.#pending.has(msg.id)) {
        const { resolve, reject } = this.#pending.get(msg.id);
        this.#pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.errors.push(msg.params?.exceptionDetails?.text || "Runtime exception");
      }
    });
    await this.send("Runtime.enable");
    await this.send("Page.enable");
  }

  send(method, params = {}) {
    const id = ++this.#id;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || "JS eval error");
    }
    return res.result?.value;
  }

  async waitFor(fnExpr, timeoutMs = 20000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await this.eval(`Boolean(${fnExpr})`);
      if (ok) return;
      await new Promise((r) => setTimeout(r, 120));
    }
    throw new Error(`Timeout aguardando: ${fnExpr}`);
  }

  close() {
    this.#ws.close();
  }
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "twcin-e2e-"));
const chromeProfile = path.join(tmpDir, "chrome-profile");
fs.mkdirSync(chromeProfile, { recursive: true });
const port = 3489;
const baseUrl = `http://127.0.0.1:${port}`;

const server = spawn(process.execPath, [serverEntry], {
  cwd: path.join(rootDir, "backend"),
  env: {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(port),
    HOST: "127.0.0.1",
    DATA_DIR: tmpDir,
    SERVE_FRONTEND: "true",
    CORS_ORIGIN: baseUrl,
    AUTO_BACKUP_HOURS: "0",
    LOG_LEVEL: "error"
  },
  stdio: ["ignore", "pipe", "pipe"]
});

let chrome = null;
let cdp = null;

try {
  // 1. Aguarda backend responder /api/health com SQLite ativo
  let healthy = false;
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        const body = await res.json();
        assert.equal(body.ok, true);
        assert.equal(body.status, "ok");
        assert.ok(typeof body.version === "string" && body.version.length > 0);
        healthy = true;
        break;
      }
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  assert.ok(healthy, "Servidor de produção não respondeu em /api/health");

  // 2. Inicia Chrome headless real para validar PWA/bundle/setup/fluxos no navegador
  chrome = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-extensions",
      "--disable-sync",
      "--mute-audio",
      "--window-size=1280,900",
      "--remote-debugging-port=0",
      `--user-data-dir=${chromeProfile}`,
      "about:blank"
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let chromeStderr = "";
  const debugPort = await new Promise((resolve, reject) => {
    const activePortFile = path.join(chromeProfile, "DevToolsActivePort");
    let settled = false;
    const finish = (portNum) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearInterval(poll);
      resolve(portNum);
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearInterval(poll);
      reject(err);
    };

    const timer = setTimeout(() => {
      fail(new Error(`Chrome não abriu porta DevTools em 30s. stderr: ${chromeStderr.slice(-600)}`));
    }, 30000);

    chrome.stderr?.on("data", (chunk) => {
      chromeStderr += String(chunk);
      const match = chromeStderr.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
      if (match && Number(match[1]) > 0) {
        finish(Number(match[1]));
      }
    });

    chrome.once("exit", (code, signal) => {
      fail(new Error(`Chrome encerrou antes do DevTools abrir (code=${code}, signal=${signal}). stderr: ${chromeStderr.slice(-600)}`));
    });

    const poll = setInterval(() => {
      if (fs.existsSync(activePortFile)) {
        try {
          const firstLine = fs.readFileSync(activePortFile, "utf8").split(/\r?\n/)[0]?.trim();
          if (firstLine && Number(firstLine) > 0) {
            finish(Number(firstLine));
          }
        } catch {
          // No Windows o Chrome pode manter o arquivo brevemente bloqueado (EBUSY) ao gravar.
        }
      }
    }, 80);
  });

  const targetsRes = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
  const targets = await targetsRes.json();
  const pageTarget = targets.find((t) => t.type === "page") ?? targets[0];
  assert.ok(pageTarget?.webSocketDebuggerUrl, "Alvo de página DevTools não encontrado");

  cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.navigate", { url: baseUrl });

  const runAxeAudit = async (screenLabel) => {
    await cdp.waitFor(`(() => {
      const page = document.querySelector('main > div');
      return !page || getComputedStyle(page).opacity === '1';
    })()`);
    const injected = await cdp.eval(`Boolean(window.axe)`);
    if (!injected) {
      await cdp.eval(axeSource);
    }
    const result = await cdp.eval(`window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
    })`);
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

  // 3. Setup inicial pela interface real no navegador (usuário padrão admin) + axe-core
  await cdp.waitFor(`document.querySelector('input[name="confirm_password"]')`);
  await runAxeAudit("Setup Inicial");
  await cdp.eval(`(() => {
    const setVal = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    setVal(document.querySelector('input[name="password"]'), 'SenhaE2E2026');
    setVal(document.querySelector('input[name="confirm_password"]'), 'SenhaE2E2026');
  })()`);
  await new Promise((r) => setTimeout(r, 80));
  await cdp.eval(`document.querySelector('form button[type="submit"]').click()`);

  // 4. Valida carregamento do AppShell após login, registro rápido de Entrada, gaveta, navegação e axe-core
  await cdp.waitFor(`document.body.innerText.includes('Administrador') && document.body.innerText.includes('Calendário')`);
  await runAxeAudit("Painel");
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Nova movimentação')).click()`);
  await cdp.waitFor(`document.querySelector('dialog[open]')`);
  await runAxeAudit("Modal Nova Movimentação");
  await cdp.eval(`(() => {
    const setVal = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const dlg = document.querySelector('dialog[open]');
    const inputs = dlg.querySelectorAll('input[type="text"], input:not([type])');
    setVal(inputs[0], 'PC Sala 09 E2E');
    const reasonBtn = Array.from(dlg.querySelectorAll('button')).find(b => b.textContent.includes('Problema em sala de aula'));
    if (reasonBtn) reasonBtn.click();
  })()`);
  await new Promise((r) => setTimeout(r, 80));
  await cdp.eval(`document.querySelector('dialog[open] button[type="submit"]').click()`);
  await cdp.waitFor(`document.body.textContent.includes('PC Sala 09 E2E') && document.body.textContent.includes('Trajetória e atualizações')`);

  // 4b. Ciclo completo na gaveta: muda etapa para Em análise, adiciona nota na timeline, abre/fecha PDF e devolve ao setor
  await cdp.eval(`Array.from(document.querySelectorAll('dialog.tw-drawer button')).find(b => b.textContent.trim() === 'Em análise').click()`);
  await cdp.waitFor(`Array.from(document.querySelectorAll('dialog.tw-drawer .tw-badge')).some(b => b.textContent.includes('Em análise'))`);
  await cdp.eval(`(() => {
    const input = document.querySelector('dialog.tw-drawer input[placeholder*="Testado"]');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Teste de bancada E2E');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await cdp.waitFor(`(() => {
    const btn = Array.from(document.querySelectorAll('dialog.tw-drawer button')).find(b => b.textContent.trim() === 'Adicionar');
    return Boolean(btn && !btn.disabled);
  })()`);
  await cdp.eval(`Array.from(document.querySelectorAll('dialog.tw-drawer button')).find(b => b.textContent.trim() === 'Adicionar').click()`);
  await cdp.waitFor(`document.querySelector('dialog.tw-drawer')?.textContent.includes('Teste de bancada E2E')`);

  // Abre e fecha PDF do comprovante
  await cdp.eval(`Array.from(document.querySelectorAll('dialog.tw-drawer button')).find(b => b.textContent.trim() === 'PDF').click()`);
  await cdp.waitFor(`document.querySelector('dialog.print-dialog[open]')?.textContent.includes('Teste de bancada E2E')`);
  await runAxeAudit("Modal PDF Comprovante");
  await cdp.eval(`document.querySelector('dialog.print-dialog button[aria-label="Fechar"]').click()`);

  // Conclui / Devolve ao setor e fecha gaveta
  await cdp.eval(`Array.from(document.querySelectorAll('dialog.tw-drawer button')).find(b => b.textContent.includes('Devolver ao setor')).click()`);
  await cdp.waitFor(`Array.from(document.querySelectorAll('dialog.tw-drawer button[type="submit"]')).some(b => b.textContent.includes('Confirmar'))`);
  await cdp.eval(`Array.from(document.querySelectorAll('dialog.tw-drawer button[type="submit"]')).find(b => b.textContent.includes('Confirmar')).click()`);
  await cdp.waitFor(`document.querySelector('dialog.tw-drawer')?.textContent.includes('Devolvido')`);
  await cdp.eval(`document.querySelector('dialog.tw-drawer button[aria-label="Fechar detalhes"]').click()`);

  // 5. Movimentações: aba Histórico completo + exclusão com ConfirmDialog
  await cdp.eval(`document.querySelector('nav button[data-nav-key="movimentacoes"]').click()`);
  await cdp.waitFor(`document.body.textContent.includes('Histórico completo')`);
  await cdp.eval(`Array.from(document.querySelectorAll('button[role="tab"]')).find(b => b.textContent.includes('Histórico completo')).click()`);
  await cdp.waitFor(`document.body.textContent.includes('PC Sala 09 E2E')`);
  await runAxeAudit("Movimentações");
  await cdp.eval(`document.querySelector('button[aria-label^="Excluir MOV-"]').click()`);
  await cdp.waitFor(`document.querySelector('dialog[open]')?.textContent.includes('Excluir movimentação')`);
  await cdp.eval(`Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.includes('Excluir movimentação')).click()`);
  await cdp.waitFor(`!document.body.textContent.includes('PC Sala 09 E2E')`);

  // 6. Calendário + Agenda PDF
  await cdp.eval(`document.querySelector('nav button[data-nav-key="calendario"]').click()`);
  await cdp.waitFor(`document.body.textContent.includes('Calendário operacional')`);
  await runAxeAudit("Calendário");
  await cdp.eval(`Array.from(document.querySelectorAll('main button')).find(b => b.textContent.includes('Gerar PDF')).click()`);
  await cdp.waitFor(`document.querySelector('dialog.print-dialog[open]')?.textContent.includes('Agenda Operacional')`);
  await cdp.eval(`document.querySelector('dialog.print-dialog button[aria-label="Fechar"]').click()`);

  // 7. Inventário: Dossiê por Setor + Catálogo opcional (criar, ver detalhes, excluir)
  await cdp.eval(`document.querySelector('nav button[data-nav-key="inventario"]').click()`);
  await cdp.waitFor(`document.body.textContent.includes('Do setor atualmente no TI')`);
  await runAxeAudit("Inventário");
  await cdp.eval(`Array.from(document.querySelectorAll('button[role="tab"]')).find(b => b.textContent.includes('Catálogo opcional')).click()`);
  await cdp.waitFor(`Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('Novo equipamento'))`);
  await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Novo equipamento')).click()`);
  await cdp.waitFor(`Boolean(document.querySelector('#new-eq-title'))`);
  await cdp.eval(`(() => {
    const dlg = document.querySelector('dialog[open]');
    const input = dlg.querySelector('input[required]');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'Projetor E2E 01');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await new Promise((r) => setTimeout(r, 50));
  await cdp.eval(`document.querySelector('dialog[open] button[type="submit"]').click()`);
  await cdp.waitFor(`document.body.textContent.includes('Projetor E2E 01')`);
  await cdp.eval(`document.querySelector('button[aria-label="Ver detalhes de Projetor E2E 01"]').click()`);
  await cdp.waitFor(`Boolean(document.querySelector('#det-eq-title'))`);
  await cdp.eval(`document.querySelector('dialog[open] button[aria-label="Fechar"]').click()`);
  await cdp.eval(`document.querySelector('button[aria-label="Excluir Projetor E2E 01"]').click()`);
  await cdp.waitFor(`document.querySelector('dialog[open]')?.textContent.includes('Excluir definitivamente')`);
  await cdp.eval(`Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.includes('Excluir definitivamente')).click()`);
  await cdp.waitFor(`!document.body.textContent.includes('Projetor E2E 01')`);

  // 8. Cadastros: cria Setor, Categoria e Local, depois exclui o Local via ConfirmDialog
  await cdp.eval(`document.querySelector('nav button[data-nav-key="cadastros"]').click()`);
  await cdp.waitFor(`document.body.innerText.includes('Setores de destino') && document.body.innerText.includes('Categorias de equipamentos')`);
  await runAxeAudit("Cadastros");
  await cdp.eval(`(() => {
    const setVal = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    setVal(document.querySelector('input[aria-label="Nome do local"]'), 'Rack 01 E2E');
  })()`);
  await new Promise((r) => setTimeout(r, 50));
  await cdp.eval(`document.querySelector('input[aria-label="Nome do local"]').closest('form').querySelector('button[type="submit"]').click()`);
  await cdp.waitFor(`document.body.textContent.includes('Rack 01 E2E')`);
  await cdp.eval(`document.querySelector('button[aria-label="Excluir Rack 01 E2E"]').click()`);
  await cdp.waitFor(`document.querySelector('dialog[open]')?.textContent.includes('Excluir definitivamente')`);
  await cdp.eval(`Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.includes('Excluir definitivamente')).click()`);
  await cdp.waitFor(`!document.body.textContent.includes('Rack 01 E2E')`);

  // 9. Equipe + Permissões Acesso: + Login com troca obrigatória de senha + Exclusão de usuário
  await cdp.eval(`document.querySelector('nav button[data-nav-key="equipe"]').click()`);
  await cdp.waitFor(`document.body.innerText.includes('Conta principal') && document.body.innerText.includes('Acesso:')`);
  await runAxeAudit("Equipe");
  await cdp.eval(`(() => {
    const setVal = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    setVal(document.querySelector('#u-fullname'), 'Operador E2E');
    setVal(document.querySelector('#u-username'), 'op_e2e');
    setVal(document.querySelector('#u-password'), 'SenhaOp2026');
    const calChk = Array.from(document.querySelectorAll('label')).find(l => l.textContent.includes('Calendário'))?.querySelector('input[type="checkbox"]');
    if (calChk && calChk.checked) calChk.click();
  })()`);
  await new Promise((r) => setTimeout(r, 60));
  await cdp.eval(`document.querySelector('#u-fullname').closest('form').querySelector('button[type="submit"]').click()`);
  await cdp.waitFor(`document.body.textContent.includes('@op_e2e')`);

  // Faz logout de @admin, entra como @op_e2e, altera senha e valida barra lateral filtrada
  await cdp.eval(`document.querySelector('aside button[aria-label="Sair"]').click()`);
  await cdp.waitFor(`Boolean(document.querySelector('dialog[open]')) || Boolean(document.querySelector('input[name="password"]'))`);
  await cdp.eval(`(() => {
    const btn = Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.includes('Sair da conta'));
    if (btn) btn.click();
  })()`);
  await cdp.waitFor(`Boolean(document.querySelector('form')) && !document.querySelector('aside')`);
  await cdp.eval(`(() => {
    const setVal = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    setVal(document.querySelector('input[name="username"]'), 'op_e2e');
    setVal(document.querySelector('input[name="password"]'), 'SenhaOp2026');
  })()`);
  await new Promise((r) => setTimeout(r, 50));
  await cdp.eval(`document.querySelector('form button[type="submit"]').click()`);
  await cdp.waitFor(`Boolean(document.querySelector('#fp-current'))`);
  await runAxeAudit("Troca obrigatória de senha");
  await cdp.eval(`(() => {
    const setVal = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    setVal(document.querySelector('#fp-current'), 'SenhaOp2026');
    setVal(document.querySelector('#fp-new'), 'NovaSenhaOp2026');
    setVal(document.querySelector('#fp-confirm'), 'NovaSenhaOp2026');
  })()`);
  await new Promise((r) => setTimeout(r, 50));
  await cdp.eval(`document.querySelector('form button[type="submit"]').click()`);
  await cdp.waitFor(`Boolean(document.querySelector('aside')) && document.body.textContent.includes('Operador E2E')`);
  const opVisibleNavKeys = await cdp.eval(`Array.from(document.querySelectorAll('nav button[data-nav-key]')).map(b => b.getAttribute('data-nav-key'))`);
  assert.ok(opVisibleNavKeys.includes("painel") && opVisibleNavKeys.includes("movimentacoes"));
  assert.ok(!opVisibleNavKeys.includes("calendario"), "Calendário deve ficar oculto para op_e2e");
  assert.ok(!opVisibleNavKeys.includes("equipe"), "Equipe deve ficar oculta para op_e2e");
  assert.ok(!opVisibleNavKeys.includes("auditoria"), "Auditoria deve ficar oculta para op_e2e");

  // Volta como @admin e exclui @op_e2e
  await cdp.eval(`document.querySelector('aside button[aria-label="Sair"]').click()`);
  await cdp.waitFor(`Boolean(document.querySelector('dialog[open]')) || !document.querySelector('aside')`);
  await cdp.eval(`(() => {
    const btn = Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.includes('Sair da conta'));
    if (btn) btn.click();
  })()`);
  await cdp.waitFor(`Boolean(document.querySelector('form')) && !document.querySelector('aside')`);
  await cdp.eval(`(() => {
    const setVal = (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    setVal(document.querySelector('input[name="username"]'), 'admin');
    setVal(document.querySelector('input[name="password"]'), 'SenhaE2E2026');
  })()`);
  await new Promise((r) => setTimeout(r, 50));
  await cdp.eval(`document.querySelector('form button[type="submit"]').click()`);
  await cdp.waitFor(`Boolean(document.querySelector('nav button[data-nav-key="equipe"]'))`);
  await cdp.eval(`document.querySelector('nav button[data-nav-key="equipe"]').click()`);
  await cdp.waitFor(`Boolean(document.querySelector('button[aria-label="Excluir Operador E2E"]'))`);
  await cdp.eval(`document.querySelector('button[aria-label="Excluir Operador E2E"]').click()`);
  await cdp.waitFor(`document.querySelector('dialog[open]')?.textContent.includes('Excluir integrante')`);
  await cdp.eval(`Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.includes('Excluir integrante')).click()`);
  await cdp.waitFor(`document.body.textContent.includes('excluído') && !document.querySelector('button[aria-label="Excluir Operador E2E"]')`);

  // 10. Auditoria + Relatório PDF
  await cdp.eval(`document.querySelector('nav button[data-nav-key="auditoria"]').click()`);
  await cdp.waitFor(`document.body.innerText.includes('Trilha imutável') && document.body.innerText.includes('Gerar PDF')`);
  await runAxeAudit("Auditoria");
  await cdp.eval(`Array.from(document.querySelectorAll('main button')).find(b => b.textContent.includes('Gerar PDF')).click()`);
  await cdp.waitFor(`document.querySelector('dialog.print-dialog[open]')?.textContent.includes('Relatório de Auditoria')`);
  await cdp.eval(`document.querySelector('dialog.print-dialog button[aria-label="Fechar"]').click()`);

  // 11. Configurações (todas as 6 abas)
  await cdp.eval(`document.querySelector('nav button[data-nav-key="configuracoes"]').click()`);
  await cdp.waitFor(`document.body.innerText.includes('Instituição') && document.body.innerText.includes('Sincronização') && document.body.innerText.includes('Backup') && document.body.innerText.includes('Sobre')`);
  await runAxeAudit("Configurações (Conta)");
  for (const [tabLabel, expectedText] of [
    ["Aparência", "Tema"],
    ["Instituição", "Endereço"],
    ["Sincronização", "Sincronizar agora"],
    ["Backup", "Exportar"],
    ["Sobre", "v2.0.0"]
  ]) {
    await cdp.eval(`Array.from(document.querySelectorAll('main button')).find(b => b.textContent.includes(${JSON.stringify(tabLabel)})).click()`);
    await cdp.waitFor(`document.body.innerText.includes(${JSON.stringify(expectedText)})`);
  }
  await runAxeAudit("Configurações (Sobre)");

  // Testa recolher e expandir barra lateral
  await cdp.eval(`document.querySelector('button[aria-label="Recolher barra lateral"]').click()`);
  await cdp.waitFor(`Boolean(document.querySelector('button[aria-label="Expandir barra lateral"]'))`);
  await cdp.eval(`document.querySelector('button[aria-label="Expandir barra lateral"]').click()`);

  assert.equal(cdp.errors.length, 0, `Erros JS inesperados no navegador: ${cdp.errors.join("; ")}`);

  // 5. Testa encerramento gracioso do servidor via SIGTERM (SQLite WAL fecha sem erro)
  server.kill("SIGTERM");
  const exitResult = await new Promise((resolve) => {
    server.once("exit", (code, signal) => resolve({ code, signal }));
  });
  if (process.platform === "win32") {
    assert.ok(
      exitResult.code === 0 || exitResult.signal === "SIGTERM",
      `Encerramento inesperado no Windows: code=${exitResult.code}, signal=${exitResult.signal}`
    );
  } else {
    assert.equal(exitResult.code, 0, "Servidor deve encerrar com código 0 no SIGTERM");
  }
  assert.ok(fs.existsSync(path.join(tmpDir, "twcin.db")), "Banco SQLite deve existir em DATA_DIR");

  // 6. Auditoria direta do banco SQLite gerado após encerramento gracioso
  const auditDb = new DatabaseSync(path.join(tmpDir, "twcin.db"));
  try {
    const integrity = auditDb.prepare("PRAGMA integrity_check;").get();
    assert.equal(integrity.integrity_check, "ok", "SQLite PRAGMA integrity_check deve retornar ok");
    const fkErrors = auditDb.prepare("PRAGMA foreign_key_check;").all();
    assert.equal(fkErrors.length, 0, "Não deve haver violações de foreign key");
    const migrations = auditDb.prepare("SELECT version FROM schema_migrations ORDER BY version").all().map((r) => r.version);
    assert.deepEqual(migrations, [1, 2, 3, 4, 5, 6, 7]);
  } finally {
    auditDb.close();
  }

  console.log("E2E Browser + Todas Funções + Integridade SQLite (SIGTERM): OK");
} finally {
  try { cdp?.close(); } catch {}
  try { chrome?.kill("SIGKILL"); } catch {}
  try { if (server.exitCode === null) server.kill("SIGKILL"); } catch {}
  await new Promise((r) => setTimeout(r, 250));
  try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {}
}
