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
