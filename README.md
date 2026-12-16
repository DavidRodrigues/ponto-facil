# PontoFácil 🕒

Aplicativo de **controle de ponto** (entrada, saída e pausas) para empresas, com
autenticação, validação de horários, histórico por dia/mês, relatórios mensais e
área administrativa para editar batidas (com motivo obrigatório e trilha de auditoria).

**Stack:** Next.js 16 (App Router) · PostgreSQL + Drizzle ORM · Tailwind CSS 4 · sesiones em cookie httpOnly.

## Rodar local

```bash
cp .env.example .env      # ajuste DATABASE_URL e os segredos
npx drizzle-kit migrate   # aplica o schema (pasta drizzle/) — ou: npx drizzle-kit push
npm run dev               # http://localhost:3000
```

Contas demo criadas automaticamente na primeira subida (se o banco estiver vazio):

- **Admin:** `admin@pontofacil.app` / senha em `ADMIN_PASSWORD` (padrão local: `admin123`)
- **Funcionário:** `maria@pontofacil.app` / senha em `DEMO_PASSWORD` (padrão local: `123456`)

## Estrutura

```
src/
  app/            páginas (/, /login, /history, /reports, /admin, /admin/users) e APIs
  components/     componentes de UI (client)
  db/             schema Drizzle (users, sessions, punches), conexão e seed
  lib/            auth (scrypt + sessão), regras de batida, fuso horário, DTOs
drizzle/          migrações SQL versionadas (drizzle-kit migrate)
render.yaml       blueprint do Render (web + Postgres)
DEPLOY.md         plano de implantação completo no Render.com
```

## Deploy no Render.com

Veja **[DEPLOY.md](./DEPLOY.md)** — cobre o deploy via `render.yaml` (Blueprint, um clique)
e a configuração manual, variáveis de ambiente, migrações, health check, domínios,
backups e limitações do plano free.

## Segurança

Senhas com **scrypt + salt**; tokens de sessão aleatórios de 256 bits com apenas o
**hash HMAC** persistido; cookie `httpOnly`, `Secure` (produção) e `SameSite=Lax`;
validação de sequência de batidas e de horários (sem futuro, máx. 31 dias atrás) no
servidor; edição/exclusão de batidas restrita a administradores com **motivo
obrigatório** e registro do horário original.
