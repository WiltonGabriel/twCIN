# Arquitetura do twCIN

Este documento explica as decisões arquiteturais, o modelo operacional de dados, o ciclo de vida das movimentações e a estratégia offline-first do **twCIN** para desenvolvedores humanos.

> Para regras operacionais voltadas a agentes de IA, consulte [`.agents.md`](../.agents.md).

---

## 1. Princípios de projeto

1. **Adequado a uma equipe de 2 técnicos de TI com mesmo nível de responsabilidade**
   O twCIN evita a complexidade de sistemas SaaS multi-equipe: não existe hierarquia rígida de permissões (`admin` vs `tecnico` bloqueando operações rotineiras). Cada técnico possui login próprio para manter autoria na trilha de auditoria (`audit_logs`) e na linha do tempo (`movement_events`), mas ambos operam todos os recursos operacionais do sistema igualmente.
2. **Movimentação no centro — inventário opcional**
   Quando um computador, projetor ou periférico chega de outro setor (ex.: *Recursos Didáticos*), o técnico precisa registrar em segundos mesmo que o item nunca tenha sido cadastrado antes. Por isso, `movements` armazena os dados operacionais diretamente (`equipment_name`, `patrimony`, `serial_number`, `category`, `origin_*`, `destination_*`, `department_*`, `reason`) e o vínculo com `catalog_equipments` (`equipment_id`) é totalmente opcional.
3. **Execução em processo único, zero dependências externas**
   Um único servidor Node.js 24+ (Fastify 5 + `node:sqlite`) serve a API REST e os arquivos estáticos do PWA (`SERVE_FRONTEND=true`), tornando o deploy simples via Docker, Windows Server ou `systemd`.

---

## 2. Modelo de dados e ciclo de vida das movimentações

O núcleo do banco SQLite é composto por:
- `movements`: registro único de cada entrada no TI, saída do TI ou transferência entre departamentos/locais.
- `movement_events`: linha do tempo cronológica de criação, mudanças de etapa no TI, notas de atendimento, confirmações de agendamento, reagendamentos, devoluções e encaminhamentos.
- `catalog_equipments`, `catalog_sectors`, `catalog_locations`: catálogos auxiliares para agilizar autocomplete, dossiê por setor e controle de disponibilidade de itens próprios recorrentes.
- `audit_logs`: log imutável com `before_json` e `after_json` para rastreabilidade completa.

### Ciclo de vida operacional

```mermaid
flowchart LR
    A["Novo registro"] -->|Agendado| S["agendado"]
    S -->|Confirmar realização| P["Em aberto"]
    S -->|Cancelar| C["cancelado"]

    A -->|Entrada no TI| E1["recebido"]
    E1 --> E2["em_analise / em_manutencao / aguardando / pronto"]
    E2 -->|Devolver ao setor| F1["devolvido"]
    E2 -->|Encaminhar| F2["encaminhado"]
    E2 -->|Finalizar no TI| F3["concluido"]

    A -->|Saída do TI| O1["em_uso"]
    O1 -->|Devolução / Baixa| F1
    O1 -->|Encaminhar| F2

    A -->|Transferência| T1["em_andamento ou concluido"]
    T1 --> F3

    F2 -.->|"Opcional: followup (parent_movement_id)"| A
```

- **Sem duplicidade de registros**: uma entrada evolui dentro do **mesmo registro** (`recebido` → `em_analise` → `em_manutencao` → `pronto` → `devolvido`). Quando um item é encaminhado para outro fluxo, opcionalmente cria-se uma movimentação filha vinculada via `parent_movement_id`, preservando a cadeia completa em `related_movements`.
- **Distinção entre previsto e efetivo**: registros agendados guardam `scheduled_at` (data prevista) e, ao serem confirmados em `POST /api/movements/:id/confirm`, gravam `out_at` (data efetiva) e registram eventual diferença automaticamente na linha do tempo.

---

## 3. Arquitetura offline-first e sincronização

O frontend utiliza **IndexedDB** via **Dexie v3** (`frontend/src/offline/db.ts`) para continuar operando mesmo em salas ou laboratórios sem cobertura de rede:

1. **Leitura local imediata**: ao abrir, a interface lê o snapshot em cache (`movements`, `movementEvents`, `equipments`, `sectors`, `locations`, `users`) e hidrata imediatamente em segundo plano via `GET /api/sync/snapshot`.
2. **Escrita otimista com fila isolada por usuário**: quando offline (ou ao falhar por erro de rede), a mutação grava registros otimistas no IndexedDB e adiciona uma operação com `client_uuid` único em `syncQueue`.
3. **Resolução de dependências e conflitos (`POST /api/sync`)**:
   - Referências offline (`equipment_client_uuid`) são resolvidas para o `equipment_id` real dentro do mesmo lote no servidor.
   - Alterações concorrentes usando `expected_version` retornam erro de conflito apenas para aquela operação, movendo-a para `failedOps` (revisável em **Configurações → Sincronização**) sem travar o restante da fila.

---

## 4. Organização modular do código

Tanto o backend quanto o frontend seguem o **Princípio de Responsabilidade Única (SRP)**:

- **Backend (`backend/src/`)**:
  - `db/migrations/`: separação entre infraestrutura (`helpers.ts`), esquema-base idempotente (`baseline.ts`), migrações históricas (`v2v3.ts`) e migração operacional v2 (`v4Operational.ts`).
  - `schemas/`: validação Zod separada por entidade (`auth`, `users`, `settings`, `catalogs`, `movements`, `sync`).
  - `services/catalogs/` e `services/movements/`: queries, mutações transacionais, ciclo de vida e helpers isolados em arquivos dedicados e expostos por barrel `index.ts`.
- **Frontend (`frontend/src/`)**:
  - `hooks/sync/`: tipos, persistência local e factories de ação por entidade (`equipmentActions`, `movementActions`, `sectorActions`).
  - `components/`: agrupamento estrito por domínio (`layout`, `common`, `movements`, `painel`, `movimentacoes`, `calendar`, `acervo`, `pdf`, `settings`).
  - `styles/`: divisão entre tokens semânticos (`tokens.css`), componentes/tabelas responsivas (`layout.css`) e diálogos/gavetas/impressão (`overlays.css`).
