# Referência da API

Todas as rotas — exceto `/api/health`, `/api/settings/public`, `/api/auth/csrf`, `/api/auth/status`, `/api/auth/setup`, `/api/auth/login` e `/api/backup/restore-initial` (apenas antes do setup inicial) — exigem um cookie de sessão `HttpOnly` válido (`twcin_session`). Requisições mutáveis autenticadas (`POST`, `PUT`, `PATCH`, `DELETE`) também exigem o header `X-CSRF-Token` igual ao cookie assinado `twcin_csrf` (Double-Submit Cookie).

As rotas autenticadas também validam permissões granulares por área (`Acesso:`) definidas em `permissions`: `painel`, `movimentacoes`, `calendario`, `inventario`, `cadastros`, `equipe`, `auditoria`, `instituicao` e `backup`. Quando o usuário não possui acesso à área exigida pela rota, a API responde `403 Forbidden`. O usuário **`@admin`** principal possui todas as permissões permanentemente.

## Saúde e configurações da instituição

- `GET /api/health` — Verifica a conectividade com o banco SQLite (`SELECT 1`), retornando `200` com `{ ok: true, status: "ok", version, uptime_s }` ou `503` em caso de falha.
- `GET /api/settings/public` — Retorna `{ settings }` com identidade da instituição, logotipo, termos de PDF, prazos e parâmetros (`app_name`, `org_name`, `org_subtitle`, `org_document`, `org_contact`, `org_address`, `loan_term_footer`, `loan_term_text`, `entry_term_text`, `logo_data_url`, `loan_default_days`, `due_alert_days`, etc.).
- `PATCH /api/settings` — Atualiza configurações institucionais (`org_address`, `loan_term_text`, `entry_term_text`, `due_alert_days` de `0–30`, `loan_default_days` de `0–365`, logotipo PNG/JPEG/WebP em base64 e identidade). Requer permissão `instituicao`.

## Autenticação e recuperação de `@admin`

- `GET /api/auth/csrf` — Garante e retorna `{ csrf_token }` no cookie `twcin_csrf` para envio em `X-CSRF-Token`.
- `GET /api/auth/status` — Verifica se o setup inicial ainda é necessário (`{ needs_setup: boolean }`).
- `POST /api/auth/setup` — Cria exclusivamente o primeiro usuário **`@admin`** (apenas senha e confirmação, sem nome completo) quando não há usuários cadastrados (com rate limit).
- `POST /api/auth/login` — Autentica o usuário e define o cookie de sessão `HttpOnly` (com rate limit rigoroso). Retorna `user` incluindo `permissions`.
- `POST /api/auth/change-password` — Atualiza a senha do usuário autenticado, rotaciona `token_version` e emite novo cookie.
- `POST /api/auth/logout` — Encerra a sessão atual e remove o cookie.
- `POST /api/auth/logout-all` — Encerra as sessões do usuário em todos os dispositivos.
- `GET /api/auth/me` — Retorna os dados do usuário autenticado atualmente (incluindo `permissions`).
- **Recuperação via `.env`**: definir `ADMIN_RESET_PASSWORD` (mín. 8 caracteres) e reiniciar o servidor redefine a senha do `@admin` no startup com `must_change_password = 1`.

## Movimentações operacionais e ciclo de vida

Exigem ao menos uma das permissões `movimentacoes`, `painel` ou `calendario` (consultas por vínculo em `inventario` também permitem `GET /api/movements/:id`):

- `GET /api/movements` — Lista movimentações com filtros (`movement_type`, `status`, `includeFinished`, `scheduledOnly`, `sector_id`, `department`, `origin`, `destination`, `from`, `to`, `overdue`, `search`).
- `GET /api/movements/:id` — Retorna `{ item, events, related_movements }`: detalhes completos, linha do tempo cronológica em `movement_events` e movimentações relacionadas (`parent_movement_id` e histórico pelo mesmo equipamento ou patrimônio).
- `POST /api/movements` — Registra uma movimentação (`entrada`, `saida`, `transferencia`) ou agendamento (`status: "agendado"` e `scheduled_at`), gerando `document_code` sequencial (`MOV-XXXX`) e evento inicial em `movement_events`.
- `PATCH /api/movements/:id` — Edita campos, reagenda datas ou altera situação com controle otimista (`expected_version`) e registro na timeline.
- `POST /api/movements/:id/events` — Registra uma nova etapa operacional e/ou nota de andamento em `movement_events` (`{ status?, title?, note?, event_at?, expected_version? }`).
- `POST /api/movements/:id/confirm` — Confirma uma movimentação `agendado` informando `occurred_at`, `contact_person`, `initial_status` e `note`, preservando `scheduled_at`.
- `POST /api/movements/:id/complete` — Encerra como `devolvido`, `encaminhado`, `concluido` ou `cancelado`, aceitando `followup` opcional na mesma transação (`parent_movement_id`).
- `POST /api/movements/:id/return` — Atalho compatível para encerrar com `outcome: "devolvido"`.
- `DELETE /api/movements/:id` — Exclui definitivamente a movimentação e sua timeline (registrando `DELETE` em `audit_logs` e restaurando a situação do equipamento vinculado para `disponivel` quando não houver outra movimentação aberta).

## Catálogos de inventário, setores, categorias e locais

- `GET /api/catalogs/equipments` (`?includeInactive=true`) e `GET /api/catalogs/equipments/:id` — Leitura para `inventario`, `cadastros`, `movimentacoes`, `painel`, `calendario`; escrita/exclusão (`POST`, `PATCH`, `DELETE`, `return-to-owner`) requer `inventario` (`DELETE` retorna `409` se o equipamento estiver fora em movimentação `em_uso`).
- `GET /api/catalogs/suggestions` — Retorna `{ equipments, sectors, categories, locations, people, reasons }`.
- `GET/POST/PATCH/DELETE /api/catalogs/sectors`, `GET/POST/PATCH/DELETE /api/catalogs/categories`, `GET/POST/PATCH/DELETE /api/catalogs/locations` — Leitura operacional; criação, edição e exclusão requerem `cadastros` ou `inventario` (históricos gravados mantêm os nomes via `ON DELETE SET NULL`).

## Equipe e auditoria

- `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `POST /api/users/:id/revoke-sessions`, `DELETE /api/users/:id` — Requer permissão `equipe`. Permite gerenciar nome completo, senha, status ativo e objeto `permissions` (`Acesso:`). Protege `@admin` contra desativação, exclusão ou perda de acesso, e impede excluir ou desativar a si mesmo ou o último usuário ativo.
- `GET /api/audit` — Consulta registros imutáveis de auditoria (`?entity=...&entity_id=...&action=...&user_id=...&from=...&to=...&q=...&limit=...&before_id=...`), paginados via `{ items, next_before_id }`. Consulta geral requer `auditoria`; consulta pontual de `AuditDrawer` (`entity=movement|catalog_equipment` com `entity_id`) aceita também as áreas operacionais correspondentes.

## Backup e restauração

- `GET /api/backup/status` — Retorna `{ enabled, interval_hours, retain_count, backup_dir, latest_file, latest_size_bytes, latest_mtime, files_count }`. Requer `backup`.
- `POST /api/backup` — Baixa cópia consistente do banco SQLite (`.db`); exige `{ password }` e permissão `backup`.
- `POST /api/backup/restore` — Restaura atomicamente um `.db` (`{ password, backup_base64 }`) rodando as migrações pendentes automaticamente. Requer `backup`.
- `POST /api/backup/restore-initial` — Importa um `.db` quando `needs_setup = true`; bloqueado com `409` após existir usuário cadastrado.

## Sincronização offline

- `GET /api/sync/snapshot` — Snapshot filtrado pelas permissões do usuário autenticado (`movements`, `movement_events`, `equipments`, `sectors`, `categories`, `locations`, `users`, `suggestions`, `settings`) para hidratação do `IndexedDB`.
- `POST /api/sync` — Processa operações enfileiradas (`equipment.*`, `movement.*`, `sector.create`, `category.create`) validando permissão por operação (`requiredPermissionsByOp`), idempotência por `client_uuid` e detecção isolada de conflitos por `version`.
