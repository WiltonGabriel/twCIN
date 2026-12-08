# twCIN

![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8%2B-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-GHCR-2496ED?logo=docker&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Offline--First-5A0FC8)
![Licença](https://img.shields.io/badge/Licen%C3%A7a-MIT-blue.svg)

Aplicação web progressiva (PWA) offline-first para gestão operacional do setor de Tecnologia da Informação do Colégio Isaac Newton — focada em entradas no TI, saídas, transferências, devoluções, agendamentos, inventário, controle de equipe por área e rastreabilidade completa.

> ⚠️ **Fase Beta:** as versões publicadas atualmente na aba de Releases estão marcadas como **Pré-release (Beta)** enquanto novas rodadas de testes reais em campo são concluídas.

## Proposta e foco operacional

O **twCIN** combina setup inicial enxuto estilo Active Directory (usuário inicial fixo `@admin`, sem nome completo e com recuperação via `ADMIN_RESET_PASSWORD`) com gestão de movimentações sem burocracia: não é obrigatório pré-cadastrar patrimônio para registrar o que entra ou sai da TI. A equipe pode ser expandida na área **Equipe** com permissões explícitas **`Acesso:`** por área do sistema.

## Principais recursos (`v2.0.0`)

- **Barra lateral retrátil e permissões por área (`Acesso:`):**
  - Menu lateral esquerdo recolhível (`236px ↔ 72px`) com até **8 áreas** filtradas automaticamente conforme as permissões de cada usuário: **Painel**, **Movimentações**, **Calendário**, **Inventário**, **Cadastros**, **Equipe**, **Auditoria** e **Configurações**.
  - Na primeira execução, cria-se o usuário padrão `@admin` (acesso total permanente e protegido). Outros integrantes recebem checkboxes individuais (`painel`, `movimentacoes`, `calendario`, `inventario`, `cadastros`, `equipe`, `auditoria`, `instituicao`, `backup`) e presets rápidos (**Operação padrão** / **Acesso total**).
- **Painel operacional (`Painel`):** visão imediata do que está **no TI aguardando atendimento**, do que está **fora/emprestado com setores**, compromissos dos próximos dias, alertas configuráveis de vencimento (`due_alert_days`) e busca global instantânea.
- **Movimentações unificadas (`Movimentações`):**
  - CRUD completo (**criar, consultar, editar etapas/dados, confirmar agendamento, concluir/encaminhar/devolver e excluir** com confirmação segura) para **Entradas no TI**, **Saídas do TI** e **Transferências**.
  - **Motivo em destaque**, linha do tempo cronológica (`movement_events`) e movimentações relacionadas (`parent_movement_id`).
- **Calendário operacional (`Calendário`):** visões **Mensal** e **Semana/Agenda** com criação rápida na data selecionada e geração de **PDF da Agenda**.
- **Inventário e Dossiê por Setor (`Inventário`):** visão consolidada por setor com **Dossiê PDF** + catálogo opcional de equipamentos com cadastro, detalhes, histórico, auditoria e exclusão protegida contra itens fora do TI.
- **Cadastros (`Cadastros`) e Equipe (`Equipe`):** criação, edição, ativação/desativação e exclusão definitiva (com validação de integridade e auditoria) de **Setores**, **Categorias**, **Locais** e **Integrantes da equipe**.
- **Auditoria (`Auditoria`) e Configurações em 6 abas (`Configurações`):**
  - Trilha imutável em `audit_logs` com filtros combinados e **Relatório de Auditoria em PDF**.
  - Abas **Conta**, **Aparência** (tema inicial seguindo o **Sistema**, cor de destaque e densidade), **Instituição** (endereço, termos customizáveis de Entrada/Saída nos PDFs, dias de alerta e pré-visualização ao vivo), **Sincronização**, **Backup** (status de backup automático `GET /api/backup/status`, CSV por período e `.db`) e **Sobre** (instalação PWA e guia de recuperação `@admin`).

---

## Subindo em servidor (Downloads e Execução Beta)

Os pacotes de teste ficam na aba **[Releases (Pré-releases Beta)](https://github.com/WiltonGabriel/twCIN/releases)** do repositório (não é preciso instalar Node.js nem compilar código para rodar em produção). O passo a passo completo está em [docs/DEPLOY.md](docs/DEPLOY.md).

### 1. Linux com Docker (recomendado)

```bash
# Exemplo usando a pré-release 2.0.0
TWCIN_VERSION=2.0.0 docker compose up -d
```

1. Acesse no navegador **`http://<IP-DO-SERVIDOR>:3333`** e defina a senha do usuário **`@admin`** (ou importe um backup `.db`).
2. Para atualizar depois sem perder dados: `TWCIN_VERSION=2.0.0 docker compose pull && TWCIN_VERSION=2.0.0 docker compose up -d`.

> Para instalar o PWA em celulares via rede local, o `docker-compose.yml` também inclui HTTPS pronto via Caddy (`docker compose --profile https up -d`). Veja detalhes em [docs/DEPLOY.md](docs/DEPLOY.md).

### 2. Linux sem Docker (pacote portátil / `systemd`)

```bash
tar -xzf twcin-vX.Y.Z-linux-x64.tar.gz
cd twcin-vX.Y.Z-linux-x64
./iniciar-twcin.sh          # execução portátil na próxima porta livre
sudo ./instalar-linux.sh    # ou instalação como serviço systemd
```

### 3. Windows / Windows Server (sem Docker)

1. Baixe **`twcin-vX.Y.Z-win-x64.zip`** na página de **Releases** e extraia em uma pasta (o pacote já traz o runtime Node.js e o wrapper WinSW embutidos).
2. **Para testar na hora (portátil):** execute **`iniciar-twcin.bat`** e acesse a URL exibida no console (padrão **`http://localhost:3333`**).
3. **Para rodar como Serviço do Windows Server:** abra o PowerShell **como Administrador** e execute `powershell -ExecutionPolicy Bypass -File .\instalar-servico.ps1` (use **`gerenciar-servico.bat`** para iniciar, parar ou reiniciar com 1 clique).

---

## Desenvolvimento local

### Pré-requisitos

- **Node.js `24.x`** ou superior (módulo nativo `node:sqlite`, sem compilação C++) e **npm `10+`**

### Instalação e execução

```bash
git clone https://github.com/WiltonGabriel/twCIN.git
cd twCIN

npm --prefix backend install
npm --prefix frontend install
npm run dev
```

No Windows PowerShell com bloqueio de scripts `.ps1`, execute `npm.cmd run dev` ou `node scripts/dev.mjs`.

- **Frontend dev:** `http://localhost:5173`
- **Backend API:** `http://localhost:3333`

### Fluxo saudável de contribuição e SemVer (`MAJOR.MINOR.PATCH`)

1. **Nunca trabalhe nem faça push direto em `main`.**
2. Crie uma branch dedicada (`feat/...`, `fix/...`, `refactor/...`, `docs/...`) a partir de `main`.
3. Faça commits pequenos e semânticos, rode todas as verificações abaixo e só então envie o `git push` e abra o Pull Request.
4. O versionamento segue **SemVer (`MAJOR.MINOR.PATCH`)** — veja as regras completas e o passo a passo de release em [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) e [.agents.md](.agents.md).

### Testes, validação e empacotamento

```bash
npm run typecheck     # Verificação de tipos (backend e frontend)
npm test              # Backend + Frontend (API, SQLite v7 e testes de UI com React Testing Library + user-event)
npm run test:backend  # Apenas suítes do backend (API + SQLite/Integridade)
npm run test:frontend # Apenas suítes do frontend (UI modular + Dexie offline)
npm run build         # Build de produção (backend + frontend PWA)
npm run test:e2e      # E2E modular no Chrome real via playwright-core (inclui offline->online e axe-core WCAG 2.1 AA)
npm run test:all      # Executa typecheck, test, build e test:e2e em sequência
npm run package:win   # Pacote portátil/serviço Windows em release/
npm run package:linux
```

---

## Estrutura modular do projeto

O projeto segue rigorosamente o Princípio de Responsabilidade Única (SRP), organizado por domínio:

```text
twCIN/
├── .github/                  # Workflows (CI, CodeQL, Release Beta), Dependabot, templates e políticas
├── backend/src/
│   ├── config/, security/    # Env, porta, auth JWT/HttpOnly, CSRF, scrypt, permissions, audit_logs
│   ├── db/migrations/        # Esquema-base idempotente e migrações versionadas (v1 .. v6)
│   ├── routes/, schemas/     # Rotas Fastify finas (CRUD + DELETE) e contratos Zod por entidade
│   └── services/
│       ├── catalogs/         # Equipamentos, setores, categorias, locais e sugestões
│       └── movements/        # Queries, mutações, ciclo de vida e eventos
├── frontend/src/
│   ├── components/           # Subpastas por domínio: layout, common (ConfirmDialog), movements,
│   │                         # painel, movimentacoes, calendar, acervo, pdf, settings
│   ├── hooks/sync/           # Estado offline-first e ações por entidade (Dexie v4)
│   ├── offline/, pages/      # Banco IndexedDB, sync engine e 8 páginas operacionais/gestão
│   └── styles/, theme/       # Tokens claro/escuro/acento, densidade compacta e overlays
├── deploy/                   # Scripts de execução e serviço (Windows Server, Linux, Caddy)
├── docs/                     # Arquitetura, API, Implantação e Guia de Contribuição
├── scripts/                  # Dev runner, versionamento, empacotador e E2E modular (scripts/e2e/ com playwright-core + axe-core)
├── .agents.md                # Guia técnico e invariantes para agentes de IA
├── CHANGELOG.md              # Histórico de versões e notas de release
├── Dockerfile                # Imagem Docker multi-stage não-root com healthcheck
└── docker-compose.yml        # Stack pronta com volume persistente e HTTPS opcional
```

## Documentação

- **Arquitetura do Sistema (Desenvolvedores):** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Guia para Agentes de IA:** [.agents.md](.agents.md)
- **Referência da API:** [docs/API.md](docs/API.md)
- **Guia de Implantação (Docker, Windows Server e Linux):** [docs/DEPLOY.md](docs/DEPLOY.md)
- **Diretrizes de Contribuição, Git Workflow e SemVer:** [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md)
- **Política de Segurança:** [.github/SECURITY.md](.github/SECURITY.md)
- **Código de Conduta:** [.github/CODE_OF_CONDUCT.md](.github/CODE_OF_CONDUCT.md)
- **Notas de Versão:** [CHANGELOG.md](CHANGELOG.md)

## Mantenedores e licença

Mantido por **Wilton Gabriel** e **Thales Marques**. Distribuído sob a [Licença MIT](LICENSE).
