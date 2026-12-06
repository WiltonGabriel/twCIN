# twCIN

![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-GHCR-2496ED?logo=docker&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Offline--First-5A0FC8)
![Licença](https://img.shields.io/badge/Licen%C3%A7a-MIT-blue.svg)

Aplicação web progressiva (PWA) offline-first para gestão operacional do setor de Tecnologia da Informação do Colégio Isaac Newton — focada em entradas no TI, saídas, transferências, devoluções, agendamentos, calendário e rastreabilidade completa.

## Proposta e foco operacional

O **twCIN** foi desenhado especificamente para a rotina de uma equipe enxuta de **2 técnicos de TI** com o mesmo nível de responsabilidade: sem burocracia de chamados para usuários finais, sem hierarquias rígidas de permissão e sem depender de cadastro prévio de patrimônio para registrar o que entra ou sai do setor.

## Principais recursos

- **Painel operacional (`Painel`):** visão imediata do que está **no TI aguardando atendimento**, do que está **fora/emprestado com setores**, compromissos dos próximos 7 dias, alertas de atraso e busca global instantânea.
- **Movimentações unificadas e sem burocracia (`Movimentações`):**
  - Registra **Entrada no TI**, **Saída do TI** (empréstimo ou entrega fixa) e **Transferência entre setores/locais** em segundos — com ou sem equipamento previamente cadastrado no catálogo.
  - **Motivo em destaque** (com sugestões rápidas por tipo), categoria, patrimônio e número de série opcionais.
  - **Ciclo de vida no mesmo registro**: entradas evoluem por etapas (`Recebido no TI` → `Em análise` → `Em manutenção` → `Aguardando` → `Pronto`) e encerram como `Devolvido`, `Encaminhado` (com criação opcional de movimentação vinculada) ou `Concluído`.
  - **Gaveta de detalhes completa**: trajetória cronológica (`movement_events`), adição rápida de notas/etapas e lista de movimentações relacionadas.
- **Calendário operacional (`Calendário`):** visão **Mensal** e **Semana/Agenda** diferenciando visualmente movimentações realizadas (borda sólida), agendamentos futuros e devoluções previstas (borda tracejada) e atrasos, com criação rápida direto na data selecionada e confirmação com registro da data efetiva.
- **Acervo e Dossiê por Departamento (`Acervo & Setores`):** visão consolidada por setor (itens do setor no TI, equipamentos da TI com o setor, agendamentos e histórico completo com **Dossiê PDF**) + catálogo opcional de equipamentos recorrentes.
- **PWA offline-first, PDFs, auditoria e backups (`Configurações`):**
  - Cache local `IndexedDB` (Dexie v3), fila offline por usuário e resolução de conflitos.
  - Comprovantes individuais e relatórios imprimíveis em PDF com assinatura e logotipo institucional.
  - Tema claro/escuro/sistema acessível, trilha imutável em `audit_logs`, exportação CSV e backup/restauração atômica `.db`.

---

## Subindo em servidor (Downloads e Execução)

Os pacotes prontos ficam na aba **[Releases](https://github.com/WiltonGabriel/twCIN/releases)** do repositório (não é preciso instalar Node.js nem compilar código para rodar em produção). O passo a passo completo está em [docs/DEPLOY.md](docs/DEPLOY.md).

### 1. Linux com Docker (recomendado)

1. Baixe o arquivo `docker-compose.yml` do Release (ou clone o repositório) e inicie:

```bash
docker compose up -d
```

2. Acesse no navegador **`http://<IP-DO-SERVIDOR>:3333`** e crie a primeira conta da equipe (ou importe um backup `.db`).
3. Para atualizar depois sem perder dados: `docker compose pull && docker compose up -d`.

> Para instalar o PWA em celulares via rede local, o `docker-compose.yml` também inclui HTTPS pronto via Caddy (`docker compose --profile https up -d`). Veja detalhes em [docs/DEPLOY.md](docs/DEPLOY.md).

### 2. Linux sem Docker (pacote portátil / `systemd`)

1. Baixe **`twcin-vX.Y.Z-linux-x64.tar.gz`** na página de **Releases** e extraia:

```bash
tar -xzf twcin-vX.Y.Z-linux-x64.tar.gz
cd twcin-vX.Y.Z-linux-x64
```

2. **Para testar na hora:** execute `./iniciar-twcin.sh`.
3. **Para rodar sempre como serviço (`systemd`):** execute `sudo ./instalar-linux.sh` (programa em `/opt/twcin`, dados em `/var/lib/twcin`).

### 3. Windows / Windows Server (sem Docker)

1. Baixe **`twcin-vX.Y.Z-win-x64.zip`** na página de **Releases** e extraia em uma pasta (o pacote já traz o runtime Node.js e o wrapper de serviço embutidos).
2. **Para testar na hora (portátil):** dê dois cliques em **`iniciar-twcin.bat`** e acesse **`http://localhost:3333`**.
3. **Para rodar sempre como Serviço do Windows Server:** abra o PowerShell **como Administrador** dentro da pasta extraída e execute:

```powershell
powershell -ExecutionPolicy Bypass -File .\instalar-servico.ps1
```

- Programa instalado em `C:\Program Files\twCIN` e dados/backups isolados em `C:\ProgramData\twCIN`.
- Adicione `-OpenFirewall` se quiser liberar automaticamente a porta TCP `3333` na rede privada/domínio.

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

### Fluxo saudável de contribuição com Git

1. **Nunca trabalhe nem faça push direto em `main`.**
2. Crie sempre uma branch específica (`feat/...`, `fix/...`, `refactor/...`, `docs/...`) a partir de `main`.
3. Faça commits pequenos e semânticos, rode todas as verificações abaixo e só então envie o `git push` e abra o Pull Request.

Veja detalhes completos em [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) e [.agents.md](.agents.md).

### Testes, validação e empacotamento

```bash
# Verificação de tipos (backend e frontend)
npm run typecheck

# Testes unitários e de integração (API SQLite + motor offline Dexie)
npm test

# Build de produção (backend + frontend PWA)
npm run build

# Teste E2E no navegador Chrome real contra o servidor de produção
npm run test:e2e

# Empacotamento local (gera em release/)
npm run package:win
npm run package:linux
```

---

## Estrutura modular do projeto

O projeto segue rigorosamente o Princípio de Responsabilidade Única (SRP), organizado por domínio:

```text
twCIN/
├── backend/src/
│   ├── config/, security/    # Env, auth JWT/HttpOnly, senha scrypt, audit_logs
│   ├── db/migrations/        # Esquema-base idempotente e migrações versionadas
│   ├── routes/, schemas/     # Rotas Fastify finas e contratos Zod por entidade
│   └── services/
│       ├── catalogs/         # Equipamentos, setores, locais e sugestões
│       └── movements/        # Queries, mutações, ciclo de vida e eventos
├── frontend/src/
│   ├── components/           # Subpastas por domínio: layout, common, movements,
│   │                         # painel, movimentacoes, calendar, acervo, pdf, settings
│   ├── hooks/sync/           # Estado offline-first e ações por entidade (Dexie v3)
│   ├── offline/, pages/      # Banco IndexedDB, sync engine e páginas enxutas
│   └── styles/, theme/       # Tokens claro/escuro, layout responsivo e overlays
├── deploy/                   # Scripts de execução e serviço (Windows Server, Linux, Caddy)
├── docs/                     # Arquitetura, API, Implantação e Guia de Contribuição
├── scripts/                  # Dev runner, versionamento, empacotador e teste E2E
├── .agents.md                # Guia técnico e invariantes para agentes de IA
├── CHANGELOG.md              # Histórico de versões e mudanças em desenvolvimento
├── Dockerfile                # Imagem Docker multi-stage não-root com healthcheck
└── docker-compose.yml        # Stack pronta com volume persistente e HTTPS opcional
```

## Documentação

- **Arquitetura do Sistema (Desenvolvedores):** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Guia para Agentes de IA:** [.agents.md](.agents.md)
- **Referência da API:** [docs/API.md](docs/API.md)
- **Guia de Implantação (Docker, Windows Server e Linux):** [docs/DEPLOY.md](docs/DEPLOY.md)
- **Diretrizes de Contribuição e Git Workflow:** [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md)
- **Notas de Versão:** [CHANGELOG.md](CHANGELOG.md)

## Mantenedores e licença

Mantido por **Wilton Gabriel** e **Thales Marques**. Distribuído sob a [Licença MIT](LICENSE).
