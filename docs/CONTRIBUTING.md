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
npm test
npm run build
npm run test:e2e   # requer Google Chrome, Chromium ou Edge instalado
```

---

## Diretrizes de arquitetura e código

- **Modularidade e SRP**: siga o Princípio de Responsabilidade Única. Organize novos módulos dentro das subpastas de domínio correspondentes (`backend/src/services/...`, `backend/src/schemas/...`, `frontend/src/components/...`, `frontend/src/hooks/sync/`), evitando arquivos monolíticos.
- **Consulte [`.agents.md`](../.agents.md) e [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md)** para conferir todas as invariantes técnicas (imports `.js` no backend `NodeNext`, proibição de `withTransaction` aninhado, sincronia offline com Dexie v3).
- **Idioma**: mantenha toda a interface, mensagens de API e documentação objetivas e consistentes em português (pt-BR).
- **Segurança e dados**: nunca faça commit de arquivos `.env`, bancos `.db`, pasta `release/`, segredos ou dados reais privados.
- **Testes, Zod e Auditoria**: adicione ou atualize testes em `backend/tests/` ou `frontend/tests/`, valide novos payloads via Zod em `backend/src/schemas/` e registre mutações em `audit_logs`.
