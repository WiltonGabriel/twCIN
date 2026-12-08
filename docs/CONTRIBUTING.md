# Contribuindo com o twCIN

Obrigado pelo interesse em contribuir com o **twCIN**. Este guia reúne o ambiente local, o fluxo de trabalho saudável com Git, as regras de arquitetura modular e as verificações obrigatórias.

---

## Fluxo de trabalho saudável com Git

Para manter o histórico limpo e evitar que alterações não testadas cheguem em produção:

1. **Nunca faça commits ou `git push` diretamente na branch `main`.**
2. Sempre parta da `main` atualizada e crie uma branch específica para sua tarefa:

```bash
git checkout main
git pull origin main
git checkout -b feat/minha-melhoria
```

Prefixos recomendados para nomes de branch:
- `feat/...` — novas funcionalidades
- `fix/...` — correções de defeitos
- `refactor/...` — reorganização interna sem mudança funcional
- `docs/...` — documentação

3. Faça **commits pequenos, atômicos e semânticos** (padrão Conventional Commits em pt-BR):
   - `feat(calendario): destaca atrasos previstos na agenda semanal`
   - `fix(movements): impede devolução com data anterior à entrada`
   - `refactor(backend): extrai helpers de resolução de setor`
   - `docs: atualiza guia de arquitetura e API`
4. Antes de enviar para o repositório remoto, rode toda a bateria de validação (`typecheck`, `test`, `build`, `test:e2e`).
5. Faça push da sua branch e abra um **Pull Request** para revisão antes do merge em `main`:

```bash
git push -u origin feat/minha-melhoria
```

---

## Ambiente de desenvolvimento

1. Certifique-se de ter **Node.js 24+** (com suporte nativo a `node:sqlite`) e **npm 10+** instalados.
2. Instale as dependências de ambos os pacotes:

```bash
npm --prefix backend install
npm --prefix frontend install
```

3. Inicie os servidores de desenvolvimento:

```bash
npm run dev
```

No Windows PowerShell com restrição para scripts `.ps1`, use `npm.cmd run dev` ou `node scripts/dev.mjs`.

---

## Verificações de qualidade

Antes de enviar sua branch ou abrir um Pull Request, garanta que todas as validações passem sem erros:

```bash
npm run typecheck
npm test              # Backend (API + SQLite) e Frontend (Testing Library + user-event + Dexie)
npm run build
npm run test:e2e      # E2E no Chrome via playwright-core + axe-core (ou `npm run test:all` para rodar tudo)
```

---

## Diretrizes de arquitetura e código

- **Modularidade e SRP**: siga o Princípio de Responsabilidade Única. Organize novos módulos dentro das subpastas de domínio correspondentes (`backend/src/services/...`, `backend/src/schemas/...`, `frontend/src/components/...`, `frontend/src/hooks/sync/`), evitando arquivos monolíticos.
- **Consulte [`.agents.md`](../.agents.md) e [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md)** para conferir todas as invariantes técnicas (imports `.js` no backend `NodeNext`, proibição de `withTransaction` aninhado, guarda `requirePermission`, sincronia offline com Dexie v4).
- **Idioma**: mantenha toda a interface, mensagens de API e documentação objetivas e consistentes em português (pt-BR).
- **Segurança e dados**: nunca faça commit de arquivos `.env`, bancos `.db`, pasta `release/`, segredos ou dados reais privados.
- **Testes, Zod e Auditoria**: adicione ou atualize testes em `backend/tests/` ou `frontend/tests/`, valide novos payloads via Zod em `backend/src/schemas/` e registre mutações em `audit_logs`.

---

## Versionamento e Releases (SemVer `MAJOR.MINOR.PATCH`)

O **twCIN** segue rigorosamente o **[Versionamento Semântico 2.0.0](https://semver.org/lang/pt-BR/)** no formato `MAJOR.MINOR.PATCH`. Enquanto o projeto estiver em **fase Beta**, os releases publicados no GitHub são marcados como **Pré-release (Beta)**.

| Incremento | Quando usar | Exemplos |
| :--- | :--- | :--- |
| **`MAJOR`** (`X.0.0`) | Mudanças estruturais amplas, alterações incompatíveis na API/banco, reorganização de navegação ou quebra de contrato | `1.1.0 → 2.0.0` (modelo `Acesso:`, navegação em 8 áreas, migrações v5/v6, CRUD completo) |
| **`MINOR`** (`1.X.0`) | Novas funcionalidades e rotas retrocompatíveis, novos campos opcionais ou melhorias visuais sem quebra | `1.0.0 → 1.1.0` (catálogo de categorias, CSRF explícito, auditoria `axe-core`) |
| **`PATCH`** (`1.1.X`) | Correções de bugs, ajustes de acessibilidade/contraste, patches de segurança ou atualizações de dependências sem recurso novo | `2.0.0 → 2.0.1` |

### Passo a passo para publicar um Release

1. Em uma branch dedicada (nunca direto em `main`), atualize todos os manifestos de uma vez:
   ```bash
   npm run version:sync -- X.Y.Z
   ```
2. Converta a seção `[Não lançado]` do [`CHANGELOG.md`](../CHANGELOG.md) para `## [X.Y.Z] - AAAA-MM-DD`, descrevendo o que mudou em `Adicionado`, `Alterado`, `Segurança`, `Corrigido` e `Removido`.
3. Execute `npm run typecheck && npm test && npm run build && npm run test:e2e`, envie o Pull Request e faça o merge em `main` após os checks do CI e CodeQL passarem.
4. Na branch `main` atualizada, crie e envie a tag anotada correspondente:
   ```bash
   git tag -a vX.Y.Z -m "twCIN vX.Y.Z (Beta)"
   git push origin vX.Y.Z
   ```
5. O workflow `.github/workflows/release.yml` lê automaticamente a seção `## [X.Y.Z]` do `CHANGELOG.md`, executa testes/E2E, publica a imagem Docker multi-arch no GHCR e cria o Release no GitHub (marcado como **Pré-release**) com os pacotes Windows/Linux e `SHA256SUMS.txt`.
