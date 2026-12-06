# Changelog

Todas as mudanças notáveis do **twCIN** são documentadas neste arquivo, seguindo [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e [Versionamento Semântico (`MAJOR.MINOR.PATCH`)](https://semver.org/lang/pt-BR/).

> ⚠️ **Fase Beta:** enquanto o sistema passa por validação em produção assistida, todos os releases no GitHub (`v1.0.0`, `v1.1.0` e `v2.0.0`) são classificados como **Pré-release (Beta)**.

## [2.0.0] - 2026-12-06 (Pré-release Beta)

### Adicionado
- **Reformulação operacional centrada em movimentações:**
  - Modelo unificado para registrar **Entrada no TI**, **Saída do TI** e **Transferência entre departamentos/locais** sem exigir cadastro patrimonial prévio no catálogo.
  - **Motivo em destaque** em formulários, listagens, gaveta de detalhes e comprovantes PDF, com sugestões rápidas (`GET /api/catalogs/suggestions`).
  - **Ciclo de vida e linha do tempo (`movement_events`):** evolução em etapas (`recebido` → `em_analise` → `em_manutencao` → `aguardando` → `pronto`) e encerramento (`devolvido`, `encaminhado`, `concluido`, `cancelado`) dentro do mesmo registro, com criação opcional de movimentação vinculada (`parent_movement_id`).
  - **Agendamentos e distinção previsto vs. efetivo:** rotas `POST /api/movements/:id/confirm`, `POST /api/movements/:id/complete` e `POST /api/movements/:id/events`.
- **Calendário operacional (`Calendário`) e Agenda PDF:**
  - Visões **Mensal** e **Semana/Agenda** diferenciando registros realizados, agendados/previstos e atrasos, criação rápida na data selecionada e geração de **PDF da Agenda do período**.
- **Controle de acesso por área (`Acesso:`) e primeiro acesso estilo Active Directory:**
  - Setup inicial simplificado criando exclusivamente o usuário padrão **`@admin`** (apenas senha + confirmação, sem nome completo), com recuperação de emergência via variável `ADMIN_RESET_PASSWORD`.
  - Página dedicada **Equipe** para criar, editar e excluir integrantes com checkboxes **`Acesso:`** granulares (`painel`, `movimentacoes`, `calendario`, `inventario`, `cadastros`, `equipe`, `auditoria`, `instituicao`, `backup`) e presets rápidos (**Operação padrão** / **Acesso total**).
  - Migração v6 automática (`permissoes-acesso-usuario`) aplicando `Acesso:` nas contas existentes e garantindo acesso total permanente e proteção contra desativação/exclusão para `@admin`.
- **Nova navegação modular em 8 áreas com barra lateral retrátil:**
  - Menu lateral esquerdo recolhível (`236px ↔ 72px`) com **Painel**, **Movimentações**, **Calendário**, **Inventário**, **Cadastros**, **Equipe**, **Auditoria** e **Configurações** filtrado dinamicamente pelas permissões do usuário.
  - Navegação móvel inferior com menu **Mais** para páginas adicionais.
- **CRUD completo (`CREATE`, `READ`, `UPDATE`, `DELETE`) com confirmação segura (`ConfirmDialog`):**
  - Novos endpoints e botões na interface para excluir definitivamente (com verificação de integridade e log `DELETE` em `audit_logs`):
    - **Cadastros:** Setores (`DELETE /api/catalogs/sectors/:id`), Categorias (`DELETE /api/catalogs/categories/:id`) e Locais (`DELETE /api/catalogs/locations/:id`).
    - **Inventário:** Equipamentos (`DELETE /api/catalogs/equipments/:id`, bloqueado com `409` enquanto houver movimentação `em_uso`, acessível na tabela e no modal de detalhes).
    - **Movimentações:** Movimentações (`DELETE /api/movements/:id`, na tabela com editar/excluir rápido e na gaveta de detalhes, restaurando automaticamente a situação do equipamento vinculado para `disponivel`).
    - **Equipe:** Integrantes secundários (`DELETE /api/users/:id`, mantendo `@admin`, o próprio usuário logado e o último usuário ativo protegidos).
- **Configurações reorganizadas em 6 abas e relatórios PDF ampliados:**
  - Abas **Conta**, **Aparência** (tema seguindo o **Sistema** por padrão, cores de destaque e densidade compacta), **Instituição** (endereço `org_address`, termos editáveis `loan_term_text` e `entry_term_text`, dias de alerta `due_alert_days` e pré-visualização ao vivo do cabeçalho), **Sincronização**, **Backup** (telemetria via `GET /api/backup/status` e CSV por intervalo de datas) e **Sobre** (instalação PWA e guia de recuperação `@admin`).
  - **Comprovante de Movimentação em PDF** ampliado com endereço institucional, termo configurável por tipo e tabela cronológica da linha do tempo (`movement_events`).
  - Novo **Relatório de Auditoria em PDF** (`AuditReportDocument`) com resumo dos filtros aplicados.
- **Arquitetura modular (SRP) e governança:**
  - Separação rigorosa de responsabilidades em migrações (`v1`–`v6`), `security/permissions.ts`, `schemas/`, `services/catalogs/`, `services/movements/`, `hooks/sync/`, `components/` por domínio e estilos em `frontend/src/styles/`.
  - Documentação completa em [`.agents.md`](.agents.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/API.md`](docs/API.md), [`docs/DEPLOY.md`](docs/DEPLOY.md) e [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) (incluindo fluxo Git e política **SemVer `MAJOR.MINOR.PATCH`**).

### Alterado
- **Renomeação de “Acervo” para “Inventário”:** menu, cabeçalho e documentos operacionais passam a usar **Inventário**, mantendo o foco genérico no setor de TI.
- **Banco offline (Dexie v4) e sincronização:** adição da tabela local `movementEvents`, filtragem de snapshot por permissão em `GET /api/sync/snapshot` e validação por operação em `POST /api/sync`.
- **Workflow de Release:** configurado para publicar versões Beta marcadas como **Pré-release** no GitHub (`prerelease: true`).

### Segurança e Acessibilidade
- **Rate limit antes do CSRF (`CodeQL`):** `@fastify/rate-limit` registrado antes da camada `preHandler` de CSRF em `backend/src/app.ts` / `backend/src/security/csrf.ts`.
- **Auditoria WCAG 2.1 AA (`axe-core`):** contraste ajustado nos tokens de tema claro (`tokens.css`) e células fora do mês no calendário (`CalendarMonthGrid.tsx`), correção de `aria-controls` condicional (`EquipmentPicker.tsx`), remoção de mismatch em `aria-label` da barra lateral (`AppShell.tsx`) e rótulos `aria-label` explícitos nos botões de ação de tabelas.

### Removido
- Páginas legadas isoladas (`InicioPage`, `EquipamentosPage`, `SetoresPage`, `GraficosPage`), aba separada `AppInstallSettingsTab` (consolidada em **Configurações → Sobre**) e personalizações visuais arbitrárias fora do design system.

---

## [1.1.0] - 2026-11-11

### Adicionado

- **Catálogo gerenciável de categorias (`Configurações → Cadastros` e `Equipamentos`):**
  - Nova tabela `catalog_categories` com endpoints dedicados (`GET/POST/PATCH /api/catalogs/categories`), sugestões unificadas e suporte à criação offline (`category.create` em `/api/sync`).
  - Seletor unificado com busca, autocompletar, criação rápida e filtro por categoria na tela de **Equipamentos**, propagando renomeações para os equipamentos vinculados.
- **Gerenciamento rápido de serviço e governança do repositório:**
  - Script interativo [`deploy/windows/gerenciar-servico.bat`](deploy/windows/gerenciar-servico.bat) para parar, iniciar, reiniciar, abrir logs ou abrir o navegador com 1 clique no Windows Server.
  - Política de segurança (`SECURITY.md`), código de conduta (`CODE_OF_CONDUCT.md`), templates de Issue/PR, `dependabot.yml`, `.gitattributes`, `.editorconfig`, `.nvmrc` e restrição `engines` (`Node.js >= 24`).
- **Segurança, qualidade e acessibilidade (`CSRF`, `CodeQL`, `axe-core` e testes de UI):**
  - Camada explícita anti-CSRF via Double-Submit Cookie assinado (`twcin_csrf` + header `X-CSRF-Token`) nas requisições mutáveis autenticadas e endpoint `GET /api/auth/csrf`.
  - Suíte de testes de componentes React (`@testing-library/react` + `jsdom`) em `frontend/tests/components.test.tsx`.
  - Auditoria automatizada de acessibilidade WCAG 2.1 AA com `axe-core` integrada ao `npm run test:e2e` (Chrome real), com ajustes de contraste nos tokens CSS e semântica ARIA (`combobox`/`listbox`).
  - Workflow `.github/workflows/codeql.yml` (análise estática JS/TS), verificação `npm audit --omit=dev --audit-level=high` no CI e documentação de limites, concorrência e dimensionamento em `docs/DEPLOY.md`.

### Alterado

- **Política empresarial de porta (`PORT_AUTO_FALLBACK`):**
  - Serviços (`WinSW`, `systemd` e Docker) usam `twcin.env` como fonte única de porta (preservada em atualizações), falham rápido com diagnóstico claro em `EADDRINUSE` e validam portas ocupadas antes da instalação (`-Port` no Windows, `TWCIN_PORT` no Linux).
  - Inicializações portáteis (`iniciar-twcin.bat` e `iniciar-twcin.sh`) habilitam `PORT_AUTO_FALLBACK=true` para subir automaticamente na próxima porta livre caso a padrão esteja em uso.

## [1.0.0] - 2026-11-10

### Principais recursos

- **Gestão completa de equipamentos e custódia (`Equipamentos`):**
  - Diferencia itens próprios do TI, estoque e equipamentos de terceiros/outros setores.
  - Vincula setor de origem (`origin_sector_id`), pessoa entregadora (`received_from`) e data/hora real de recebimento (`received_at`).
  - Fluxo de **Devolver ao dono** com data/hora, recebedor, observações e filtro dedicado **Devolvidos ao dono**.
- **Visão unificada por setor (`Por Setor` / Dossiê):**
  - Consulta única para comprovar tudo de um setor específico (o que está com o setor agora, o que está na TI para conserto, o que já foi devolvido ao dono e repasses/histórico), com filtro por data e PDF consolidado.
- **Movimentações e termos imprimíveis (`Movimentações` e PDF):**
  - Empréstimos com prazo configurável, instalações fixas, filtros por setor também na aba **Em aberto**, códigos `MOV-XXXX` e PDFs com assinatura tanto para movimentações quanto para entrada/devolução de itens de terceiros.
- **PWA offline-first com sincronização segura:**
  - Armazenamento local em `IndexedDB` (Dexie), fila offline por usuário, resolução automática de referências offline (`equipment_client_uuid`) e detecção de conflitos por versão.
- **Personalização visual, editor de imagem e backup portátil:**
  - Temas claro/escuro/sistema, paletas institucionais com contraste garantido, imagem de fundo, logo sincronizada com o favicon da guia e editor/recortador integrado com conversão automática para WebP e download.
  - Exportação CSV, exportação e restauração atômica de backup `.db` (inclusive na tela inicial de uma nova instalação) e backups automáticos programados em disco.
- **Empacotamento e operação em servidor:**
  - Docker multi-arch (`Dockerfile` + `docker-compose.yml`), pacote autossuficiente para Windows Server (com suporte portátil e serviço nativo via WinSW) e pacote Linux (`systemd`).
