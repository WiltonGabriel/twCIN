# Referência da API

Todas as rotas — exceto `/api/health`, `/api/settings/public`, `/api/auth/csrf`, `/api/auth/status`, `/api/auth/setup`, `/api/auth/login` e `/api/backup/restore-initial` (apenas antes do setup inicial) — exigem um cookie de sessão `HttpOnly` válido (`twcin_session`). Requisições mutáveis autenticadas (`POST`, `PUT`, `PATCH`, `DELETE`) também exigem o header `X-CSRF-Token` igual ao cookie assinado `twcin_csrf` (Double-Submit Cookie).

## Saúde e configurações da organização

- `GET /api/health` — Verifica a conectividade com o banco SQLite (`SELECT 1`), retornando `200` com `{ ok: true, status: "ok", version, uptime_s }` ou `503` em caso de falha.
- `GET /api/settings/public` — Retorna `{ settings }` com identidade da organização, logotipo, prazo padrão e parâmetros institucionais (`app_name`, `org_name`, `org_subtitle`, `org_document`, `org_contact`, `loan_term_footer`, `logo_data_url`, `loan_default_days`, etc.).
- `PATCH /api/settings` — Atualiza nome do sistema/organização, dados institucionais, logotipo (PNG/JPEG/WebP em base64) e `loan_default_days` (`0–365`). Acessível a qualquer usuário autenticado da equipe.

## Autenticação

- `GET /api/auth/csrf` — Garante e retorna `{ csrf_token }` no cookie `twcin_csrf` para envio em `X-CSRF-Token`.
- `GET /api/auth/status` — Verifica se o setup inicial ainda é necessário (`{ needs_setup: boolean }`).
- `POST /api/auth/setup` — Cria a primeira conta da equipe quando não há usuários cadastrados (com rate limit).
- `POST /api/auth/login` — Autentica o usuário e define o cookie de sessão `HttpOnly` (com rate limit rigoroso).
- `POST /api/auth/change-password` — Atualiza a senha do usuário autenticado, rotaciona `token_version` e emite novo cookie.
- `POST /api/auth/logout` — Encerra a sessão atual e remove o cookie.
- `POST /api/auth/logout-all` — Encerra as sessões do usuário em todos os dispositivos.
- `GET /api/auth/me` — Retorna os dados do usuário autenticado atualmente.

## Movimentações operacionais e ciclo de vida

O núcleo do twCIN controla **entradas no TI** (`entrada`), **saídas do TI** (`saida`) e **transferências entre departamentos/locais** (`transferencia`), inclusive **agendamentos** (`status: "agendado"`). Não é obrigatório pré-cadastrar o item no catálogo de equipamentos.

- `GET /api/movements` — Lista movimentações com filtros opcionais:
  - `movement_type` (`entrada` | `saida` | `transferencia`)
  - `status` (`agendado`, `recebido`, `em_analise`, `em_manutencao`, `aguardando`, `pronto`, `em_uso`, `em_andamento`, `devolvido`, `encaminhado`, `concluido`, `cancelado`)
  - `includeFinished=true` (inclui encerradas), `scheduledOnly=true`
  - `sector_id`, `department` / `sector`, `origin`, `destination`
  - `from`, `to` (intervalo ISO em `COALESCE(scheduled_at, out_at)`)
  - `overdue=true`, `search` (busca em código `MOV`, item, patrimônio, série, categoria, motivo, setores, locais, contato e notas).
- `GET /api/movements/:id` — Retorna `{ item, events, related_movements }`: detalhes completos, linha do tempo cronológica em `movement_events` e movimentações relacionadas (pai/filhos via `parent_movement_id` e histórico pelo mesmo equipamento ou patrimônio).
- `POST /api/movements` — Registra uma movimentação (ou agendamento com `status: "agendado"` e `scheduled_at`), gerando `document_code` sequencial (`MOV-XXXX`) e evento inicial em `movement_events`. Campos como `patrimony`, `serial_number`, `category`, `equipment_id` e `contact_person` são opcionais. Payloads legados (`emprestimo` / `instalacao_fixa`) são normalizados automaticamente.
- `PATCH /api/movements/:id` — Edita campos, reagenda datas ou altera situação com controle otimista (`expected_version`) e registro automático na timeline.
- `POST /api/movements/:id/events` — Registra uma nova etapa operacional (ex.: `em_analise` → `em_manutencao` → `pronto`) e/ou uma nota de andamento em `movement_events` dentro da mesma movimentação (`{ status?, title?, note?, event_at?, expected_version? }`).
- `POST /api/movements/:id/confirm` — Confirma a realização de uma movimentação `agendado` informando `occurred_at` (data efetiva), `contact_person`, `initial_status` e `note`, preservando `scheduled_at` para comparação.
- `POST /api/movements/:id/complete` — Encerra uma movimentação como `devolvido`, `encaminhado`, `concluido` ou `cancelado`, aceitando `completed_at`, `return_person`, `return_destination`, `note`, `cancel_reason` e um `followup` opcional para criar na mesma transação uma movimentação encadeada com `parent_movement_id`.
- `POST /api/movements/:id/return` — Atalho compatível para encerrar com `outcome: "devolvido"`.

## Catálogo opcional de equipamentos, setores, categorias, locais e sugestões

- `GET /api/catalogs/equipments` (`?includeInactive=true`) e `GET /api/catalogs/equipments/:id` (detalhes + movimentações vinculadas).
- `POST /api/catalogs/equipments`, `PATCH /api/catalogs/equipments/:id`, `POST /api/catalogs/equipments/:id/return-to-owner`.
- `GET /api/catalogs/suggestions` — Retorna `{ equipments, sectors, categories, locations, people, reasons }` combinando catálogos ativos e histórico recente para autocomplete.
- `GET/POST /api/catalogs/sectors`, `PATCH /api/catalogs/sectors/:id`
- `GET/POST /api/catalogs/categories`, `PATCH /api/catalogs/categories/:id`
- `GET/POST /api/catalogs/locations`, `PATCH /api/catalogs/locations/:id`

## Equipe de TI e auditoria

- `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `POST /api/users/:id/revoke-sessions` — Gestão das contas da equipe (protege contra desativar a si mesmo ou o último usuário ativo).
- `GET /api/audit` — Consulta registros imutáveis de auditoria (`?entity=...&entity_id=...&action=...&user_id=...&from=...&to=...&q=...&limit=...&before_id=...`), paginados via `{ items, next_before_id }`.

## Backup e restauração

- `POST /api/backup` — Baixa cópia consistente do banco SQLite (`.db`); exige `{ password }` do usuário autenticado.
- `POST /api/backup/restore` — Restaura atomicamente um `.db` (`{ password, backup_base64 }`) rodando as migrações pendentes automaticamente.
- `POST /api/backup/restore-initial` — Importa um `.db` quando `needs_setup = true`; bloqueado com `409` após existir usuário cadastrado.

## Sincronização offline

- `GET /api/sync/snapshot` — Snapshot completo (`movements`, `movement_events`, `equipments`, `sectors`, `categories`, `locations`, `users`, `suggestions`, `settings`) para hidratação do `IndexedDB`.
- `POST /api/sync` — Processa operações enfileiradas (`equipment.*`, `movement.create`, `movement.update`, `movement.confirm`, `movement.complete`, `movement.add_event`, `movement.return`, `sector.create`, `category.create`) com idempotência por `client_uuid` e detecção isolada de conflitos por `version`.
