# Guia de Implantação em Servidor (`Docker`, `Linux` e `Windows Server`)

O **twCIN** foi projetado para rodar em **um único processo**, sem banco externo nem compilação em C/C++ (`node:sqlite` nativo), mantendo o código separado do diretório de dados persistentes (`twcin.db`, `.jwt_secret`, `backups/` e `logs/`).

## Onde baixar cada versão

Na aba **[Releases](https://github.com/WiltonGabriel/twCIN/releases)** do GitHub você encontra os artefatos prontos de cada versão junto com `SHA256SUMS.txt`:

- **Docker (`Linux`):** arquivo `docker-compose.yml` + imagem multi-arch em `ghcr.io/wiltongabriel/twcin` (`linux/amd64` e `linux/arm64`).
- **Linux sem Docker:** `twcin-vX.Y.Z-linux-x64.tar.gz` (com runtime Node.js incluído + scripts de serviço `systemd`).
- **Windows / Windows Server:** `twcin-vX.Y.Z-win-x64.zip` (com runtime Node.js + wrapper de serviço `WinSW` .NET 4.0+ incluídos).

---

## 1. Docker (Recomendado para servidores Linux)

### Subindo direto do código ou do Release (`docker compose`)

1. Baixe `docker-compose.yml` do Release (ou clone o repositório):

```bash
docker compose up -d
```

> Se estiver no repositório clonado e quiser compilar localmente antes de existir imagem no registry, execute `docker compose up -d --build`.

2. Acesse no navegador: **`http://<IP-DO-SERVIDOR>:3333`**.
3. O primeiro acesso exibirá o assistente para criar a primeira conta da equipe de TI ou importar um backup `.db`.

### Boas práticas já configuradas no `docker-compose.yml`

- Roda sem privilégios de `root` (`USER node`), com sistema raiz `read_only: true`, `/tmp` em memória e `cap_drop: [ALL]`.
- Dados persistidos exclusivamente no volume nomeado `twcin_data` (`/data`).
- Reinício automático em quedas (`restart: unless-stopped`), rotação de logs (`10m × 5`) e `HEALTHCHECK` verificando o SQLite em `/api/health`.
- Backup automático em `/data/backups` a cada 24h (retendo os últimos 14 arquivos).

### Atualizando no Docker (sem perder dados)

```bash
docker compose pull
docker compose up -d
```

As migrações do SQLite (incluindo a evolução v3 → v4) rodam automaticamente na inicialização de forma idempotente e preservam 100% dos registros existentes.

### Habilitando HTTPS interno para instalar PWA em celulares

Para instalar o PWA via navegador em celulares na rede local, navegadores exigem HTTPS. O `docker-compose.yml` inclui um proxy **Caddy** opcional:

```bash
TWCIN_DOMAIN=ti.suaempresa.local COOKIE_SECURE=true TRUST_PROXY=caddy \
  docker compose --profile https up -d
```

---

## 2. Windows Server (Sem precisar de Docker)

Baixe o arquivo **`twcin-vX.Y.Z-win-x64.zip`** da página de **Releases** no GitHub e extraia a pasta no servidor. O pacote oficial já inclui o runtime **Node.js 24 LTS** e o wrapper de serviço **WinSW**, sem precisar instalar dependências na máquina.

### Opção A — Teste / Execução portátil imediata

1. Abra a pasta extraída.
2. Dê dois cliques em **`iniciar-twcin.bat`**.
3. Abra **`http://localhost:3333`** no navegador.

Todos os dados ficam dentro da subpasta `.\data\` ao lado do script.

### Opção B — Instalar como Serviço nativo do Windows Server (Recomendado)

Para continuar rodando mesmo sem usuário logado, iniciar no boot e reiniciar automaticamente em quedas:

1. Abra o **PowerShell como Administrador** dentro da pasta extraída.
2. Execute:

```powershell
powershell -ExecutionPolicy Bypass -File .\instalar-servico.ps1
```

> Se quiser que o script também crie a regra no Firewall do Windows para a rede Privada/Domínio na porta `3333`, adicione `-OpenFirewall`.

**O que o instalador faz sem invadir o sistema:**
- Copia os arquivos do programa para `C:\Program Files\twCIN` (imutável).
- Mantém banco, `.jwt_secret`, `twcin.env`, backups automáticos e logs rotacionados em **`C:\ProgramData\twCIN`** com permissões NTFS restritas a `Administrators`, `SYSTEM` e `NT AUTHORITY\LOCAL SERVICE`.
- Registra o serviço **`twCIN`** rodando sob a conta restrita **`NT AUTHORITY\LocalService`** (sem privilégio de Administrador).

### Atualizando ou removendo no Windows Server

- **Atualizar:** baixe e extraia o novo `.zip` e execute novamente `.\instalar-servico.ps1`. O script para o serviço, substitui apenas `C:\Program Files\twCIN`, preserva 100% dos dados em `C:\ProgramData\twCIN` e sobe o serviço já migrado.
- **Remover serviço:** execute `.\desinstalar-servico.ps1` (os dados em `C:\ProgramData\twCIN` continuam preservados, a menos que passe `-PurgeData`).

---

## 3. Servidor Linux sem Docker (`systemd`)

Baixe **`twcin-vX.Y.Z-linux-x64.tar.gz`** nos Releases e extraia:

```bash
tar -xzf twcin-vX.Y.Z-linux-x64.tar.gz
cd twcin-vX.Y.Z-linux-x64
```

- **Teste rápido:** `./iniciar-twcin.sh`
- **Serviço systemd dedicado:** `sudo ./instalar-linux.sh`
  - Programa em `/opt/twcin`, dados em `/var/lib/twcin`, rodando sob o usuário de sistema `twcin` com `ProtectSystem=strict` e `NoNewPrivileges=true`.
- **Atualizar:** repita `sudo ./instalar-linux.sh` com a nova versão extraída (os dados em `/var/lib/twcin` não são sobrescritos).

---

## 4. Variáveis de ambiente principais

Consulte [`backend/.env.example`](../backend/.env.example) (copiado como `data/twcin.env` / `C:\ProgramData\twCIN\twcin.env` nos pacotes):

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `PORT` | `3333` | Porta HTTP do servidor |
| `DATA_DIR` | `./data` | Pasta onde ficam `twcin.db`, `.jwt_secret` e `backups/` |
| `SERVE_FRONTEND` | `false` (`true` nos pacotes) | Serve o frontend PWA junto à API |
| `AUTO_BACKUP_HOURS` | `24` (em produção) | Intervalo do backup automático em disco (`0` desativa) |
| `AUTO_BACKUP_RETAIN` | `14` | Quantidade máxima de backups automáticos mantidos |
| `COOKIE_SECURE` | `false` | Defina `true` apenas quando publicar atrás de HTTPS |
| `TRUST_PROXY` | `false` | Defina `true` ou IP do proxy reverso (Caddy/Nginx/IIS) |
| `CORS_ORIGIN` | `http://localhost:5173` | Origens extras permitidas (com `SERVE_FRONTEND=true`, acessos pelo mesmo IP/host já são aceitos) |
| `ADMIN_RESET_PASSWORD` | vazio | Senha temporária (>= 8 caracteres) para redefinir a senha do `@admin` ao reiniciar o servidor; remova após usar |
