# Changelog

Todas as mudanças notáveis do **twCIN** são documentadas neste arquivo, seguindo [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Não lançado]

### Adicionado
- **Reformulação operacional v2 centrada em movimentações:**
  - Modelo unificado para registrar **Entrada no TI**, **Saída do TI** (empréstimo ou instalação fixa) e **Transferência entre departamentos/locais** sem exigir cadastro patrimonial prévio no catálogo.
  - **Motivo em destaque** em todos os formulários, listagens, gaveta de detalhes e comprovantes PDF, com presets e autocomplete inteligente (`GET /api/catalogs/suggestions`).
  - **Ciclo de vida e linha do tempo (`movement_events`):** evolução de atendimentos em etapas (`recebido` → `em_analise` → `em_manutencao` → `aguardando` → `pronto`) e encerramento (`devolvido`, `encaminhado`, `concluido`, `cancelado`) dentro do mesmo registro, com criação opcional de movimentação vinculada (`parent_movement_id`) e histórico de movimentações relacionadas.
  - **Agendamentos e distinção previsto vs. efetivo:** rotas `POST /api/movements/:id/confirm`, `POST /api/movements/:id/complete` e `POST /api/movements/:id/events`, além de confirmação com registro de data efetiva distinta da prevista.
- **Calendário operacional (`Calendário`):**
  - Visões **Mensal** e **Semana/Agenda** com diferenciação visual entre eventos realizados, agendados/previstos e atrasados, clique no dia para agendar e abertura direta da gaveta de detalhes.
- **Nova interface e experiência do usuário:**
  - Navegação enxuta em 5 áreas (**Painel**, **Movimentações**, **Calendário**, **Acervo & Setores**, **Configurações**) com gaveta lateral nativa (`<dialog class="tw-drawer">`), modo claro/escuro/sistema acessível e tabelas responsivas com `@container`.
- **Arquitetura modular (SRP) e documentação:**
  - Separação de migrações (`backend/src/db/migrations/`), schemas (`backend/src/schemas/`), serviços (`services/catalogs/`, `services/movements/`), engine reativo (`frontend/src/hooks/sync/`), componentes por domínio em `frontend/src/components/` e estilos em `frontend/src/styles/`.
  - Criação de [`.agents.md`](.agents.md) e [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), reorganização de [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) com fluxo saudável de Git e limpeza da raiz.

### Alterado
- **Acesso igualitário para a equipe de TI:** removidas restrições artificiais entre perfis `admin` e `tecnico` nas rotas de equipe, configurações e backup (mantendo proteção contra auto-desativação, último usuário ativo e confirmação por senha para backup/restauração).
- **Migração v4 automática (`movimentacoes-operacionais-v2`):** bancos v3 existentes têm empréstimos, instalações fixas e custódias de terceiros migrados automaticamente com 100% de preservação de dados e geração de eventos iniciais.
- **Banco offline (Dexie v3) e sincronização:** adição da tabela local `movementEvents` e das operações `movement.confirm`, `movement.complete` e `movement.add_event` no lote `/api/sync`.

### Removido
- Páginas legadas isoladas (`InicioPage`, `EquipamentosPage`, `SetoresPage`, `GraficosPage`) e personalização arbitrária de papel de parede/paletas (`AppearancePanel`), consolidadas no novo fluxo operacional e design system único.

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
