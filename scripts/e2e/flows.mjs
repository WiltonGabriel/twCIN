import assert from "node:assert/strict";

export async function runAllE2eFlows(page, context, runAxeAudit) {
  // 1. Setup inicial pela interface real (@admin sem nome completo) + axe-core
  await page.locator('input[name="confirm_password"]').waitFor();
  await runAxeAudit("Setup Inicial");
  await page.locator('input[name="password"]').fill("SenhaE2E2026");
  await page.locator('input[name="confirm_password"]').fill("SenhaE2E2026");
  await page.getByRole("button", { name: /Criar primeiro usuário/i }).click();

  // 2. Painel + Nova Movimentação + Gaveta (etapa, nota na timeline, PDF e devolução)
  await page.getByText("Administrador").waitFor();
  await page.locator('nav button[data-nav-key="calendario"]').waitFor();
  await runAxeAudit("Painel");

  await page.getByRole("button", { name: /Nova movimentação/i }).click();
  const modal = page.locator("dialog[open]");
  await modal.waitFor();
  await runAxeAudit("Modal Nova Movimentação");
  await modal.getByPlaceholder(/Computador Sala 12/i).fill("PC Sala 09 E2E");
  await modal.getByRole("button", { name: "Problema em sala de aula" }).click();
  await modal.locator('button[type="submit"]').click();

  const drawer = page.locator("dialog.tw-drawer");
  await drawer.getByText("PC Sala 09 E2E").waitFor();
  await drawer.getByText("Trajetória e atualizações").waitFor();

  await drawer.getByRole("button", { name: "Em análise", exact: true }).click();
  await drawer.locator(".tw-badge", { hasText: "Em análise" }).waitFor();

  await drawer.getByLabel(/Registrar andamento/i).fill("Teste de bancada E2E");
  await drawer.getByRole("button", { name: "Adicionar", exact: true }).click();
  await drawer.getByText("Teste de bancada E2E").waitFor();

  await drawer.getByRole("button", { name: "PDF", exact: true }).click();
  const printDlg = page.locator("dialog.print-dialog[open]");
  await printDlg.getByText("Teste de bancada E2E").waitFor();
  await runAxeAudit("Modal PDF Comprovante");
  await printDlg.getByRole("button", { name: "Fechar" }).click();

  await drawer.getByRole("button", { name: /Devolver ao setor/i }).click();
  await drawer.locator('button[type="submit"]', { hasText: "Confirmar" }).click();
  await drawer.locator(".tw-badge", { hasText: "Devolvido" }).waitFor();
  await drawer.getByRole("button", { name: "Fechar detalhes" }).click();

  // 3. Movimentações: Histórico completo + exclusão via ConfirmDialog
  await page.locator('nav button[data-nav-key="movimentacoes"]').click();
  await page.getByRole("tab", { name: /Histórico completo/i }).click();
  await page.getByText("PC Sala 09 E2E").waitFor();
  await runAxeAudit("Movimentações");

  await page.locator('button[aria-label^="Excluir MOV-"]').first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir movimentação" }).click();
  await page.getByText("PC Sala 09 E2E").waitFor({ state: "detached" });

  // 4. Fluxo Offline -> Online real (Dexie + syncQueue + reconciliação)
  await context.setOffline(true);
  await page.locator("aside").getByText("Offline").waitFor();
  await page.getByRole("button", { name: /Nova movimentação/i }).click();
  const offlineModal = page.locator("dialog[open]");
  await offlineModal.getByPlaceholder(/Computador Sala 12/i).fill("Switch Offline E2E");
  await offlineModal.getByRole("button", { name: "Problema em sala de aula" }).click();
  await offlineModal.locator('button[type="submit"]').click();
  await drawer.getByText("Switch Offline E2E").waitFor();
  await drawer.getByRole("button", { name: "Fechar detalhes" }).click();

  await page.getByRole("tab", { name: /Em andamento/i }).click();
  await page.getByText("Switch Offline E2E").waitFor();

  await context.setOffline(false);
  await page.locator("aside").getByText(/Sincronizado/i).waitFor({ timeout: 20000 });
  await page.locator("text=pendente sync").waitFor({ state: "detached", timeout: 15000 });

  await page.locator('button[aria-label^="Excluir MOV-"]').first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir movimentação" }).click();
  await page.getByText("Switch Offline E2E").waitFor({ state: "detached" });

  // 5. Calendário + Agenda PDF
  await page.locator('nav button[data-nav-key="calendario"]').click();
  await page.getByRole("heading", { name: "Calendário operacional" }).waitFor();
  await runAxeAudit("Calendário");
  await page.locator("main").getByRole("button", { name: /Gerar PDF/i }).click();
  await page.locator("dialog.print-dialog[open]").getByText("Agenda Operacional").waitFor();
  await page.locator("dialog.print-dialog").getByRole("button", { name: "Fechar" }).click();

  // 6. Inventário: Dossiê + Catálogo opcional (criar, ver detalhes, excluir)
  await page.locator('nav button[data-nav-key="inventario"]').click();
  await page.getByText("Do setor atualmente no TI").waitFor();
  await runAxeAudit("Inventário");

  await page.getByRole("tab", { name: /Catálogo opcional/i }).click();
  await page.getByRole("button", { name: /Novo equipamento/i }).click();
  const eqModal = page.locator("dialog[open]");
  await eqModal.locator("input[required]").fill("Projetor E2E 01");
  await eqModal.locator('button[type="submit"]').click();
  await page.getByText("Projetor E2E 01").waitFor();

  await page.getByRole("button", { name: "Ver detalhes de Projetor E2E 01" }).click();
  await page.locator("#det-eq-title").waitFor();
  await page.locator("dialog[open]").getByRole("button", { name: "Fechar" }).click();

  await page.getByRole("button", { name: "Excluir Projetor E2E 01" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir definitivamente" }).click();
  await page.getByText("Projetor E2E 01").waitFor({ state: "detached" });

  // 7. Cadastros: criar e excluir Local via ConfirmDialog
  await page.locator('nav button[data-nav-key="cadastros"]').click();
  await page.getByText("Setores de destino").waitFor();
  await page.getByText("Categorias de equipamentos").waitFor();
  await runAxeAudit("Cadastros");

  const locInput = page.getByLabel("Nome do local");
  await locInput.fill("Rack 01 E2E");
  await locInput.locator("xpath=ancestor::form").locator('button[type="submit"]').click();
  await page.getByText("Rack 01 E2E").waitFor();

  await page.getByRole("button", { name: "Excluir Rack 01 E2E" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir definitivamente" }).click();
  await page.getByText("Rack 01 E2E").waitFor({ state: "detached" });

  // 8. Equipe + Permissões Acesso: + Login com troca obrigatória de senha + Exclusão
  await page.locator('nav button[data-nav-key="equipe"]').click();
  await page.getByText("Conta principal").waitFor();
  await runAxeAudit("Equipe");

  await page.locator("#u-fullname").fill("Operador E2E");
  await page.locator("#u-username").fill("op_e2e");
  await page.locator("#u-password").fill("SenhaOp2026");
  const calChk = page.locator("form label", { hasText: "Calendário" }).locator('input[type="checkbox"]');
  if (await calChk.isChecked()) {
    await calChk.uncheck();
  }
  await page.getByRole("button", { name: "Cadastrar integrante" }).click();
  await page.getByText("@op_e2e").waitFor();

  // Logout @admin -> login @op_e2e -> troca obrigatória de senha
  await page.locator('aside button[aria-label="Sair"]').click();
  await page.getByRole("dialog").getByRole("button", { name: /Sair da conta/i }).click();
  await page.locator('input[name="username"]').waitFor();
  await page.locator('input[name="username"]').fill("op_e2e");
  await page.locator('input[name="password"]').fill("SenhaOp2026");
  await page.getByRole("button", { name: "Entrar" }).click();

  await page.locator("#fp-current").waitFor();
  await runAxeAudit("Troca obrigatória de senha");
  await page.locator("#fp-current").fill("SenhaOp2026");
  await page.locator("#fp-new").fill("NovaSenhaOp2026");
  await page.locator("#fp-confirm").fill("NovaSenhaOp2026");
  await page.getByRole("button", { name: /Salvar nova senha/i }).click();

  await page.locator("aside").getByText("Operador E2E").waitFor();
  const visibleKeys = await page.locator("nav button[data-nav-key]").evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-nav-key"))
  );
  assert.ok(visibleKeys.includes("painel") && visibleKeys.includes("movimentacoes"));
  assert.ok(!visibleKeys.includes("calendario"), "Calendário deve ficar oculto para op_e2e");
  assert.ok(!visibleKeys.includes("equipe"), "Equipe deve ficar oculta para op_e2e");
  assert.ok(!visibleKeys.includes("auditoria"), "Auditoria deve ficar oculta para op_e2e");

  // Volta como @admin e exclui @op_e2e
  await page.locator('aside button[aria-label="Sair"]').click();
  await page.getByRole("dialog").getByRole("button", { name: /Sair da conta/i }).click();
  await page.locator('input[name="username"]').waitFor();
  await page.locator('input[name="username"]').fill("admin");
  await page.locator('input[name="password"]').fill("SenhaE2E2026");
  await page.getByRole("button", { name: "Entrar" }).click();

  await page.locator('nav button[data-nav-key="equipe"]').click();
  await page.getByRole("button", { name: "Excluir Operador E2E" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir integrante" }).click();
  await page.getByRole("button", { name: "Excluir Operador E2E" }).waitFor({ state: "detached" });

  // 9. Auditoria + Relatório PDF
  await page.locator('nav button[data-nav-key="auditoria"]').click();
  await page.getByText(/Trilha imutável/i).waitFor();
  await runAxeAudit("Auditoria");
  await page.locator("main").getByRole("button", { name: /Gerar PDF/i }).click();
  await page.locator("dialog.print-dialog[open]").getByText("Relatório de Auditoria").waitFor();
  await page.locator("dialog.print-dialog").getByRole("button", { name: "Fechar" }).click();

  // 10. Configurações (todas as 6 abas) + recolher/expandir barra lateral
  await page.locator('nav button[data-nav-key="configuracoes"]').click();
  await runAxeAudit("Configurações (Conta)");
  for (const [tabLabel, expectedText] of [
    ["Aparência", "Tema de cores"],
    ["Instituição", "Endereço"],
    ["Sincronização", "Sincronizar agora"],
    ["Backup", "Backup automático"],
    ["Sobre", "v2.0.0"]
  ]) {
    await page.locator("main").getByRole("button", { name: new RegExp(tabLabel, "i") }).click();
    await page.locator("main").getByText(expectedText).first().waitFor();
  }
  await runAxeAudit("Configurações (Sobre)");

  await page.getByRole("button", { name: "Recolher barra lateral" }).click();
  await page.getByRole("button", { name: "Expandir barra lateral" }).click();
}
