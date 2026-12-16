# Plano de imperdiet — PontoFácil no Render.com

Este documento descreve como publicar o **PontoFácil** (Next.js 16 + PostgreSQL/Drizzle)
no Render, de duas formas: **Blueprint automático (`render.yaml`)** ou **configuração manual**.
O repositório já está pronto para isso: migrações versionadas em `drizzle/`, config do
Drizzle lendo `DATABASE_URL` do ambiente, health check em `/api/health` e seed automático.

---

## 1. Pré-requisitos

- Conta no [render.com](https://render.com) (login com GitHub funciona bem).
- O código em um repositório Git (GitHub/GitLab/Bitbucket) — o Render faz deploy a partir do git.
- Node.js: o arquivo `.node-version` (22) já fixa a versão que o Render usa no build.
- `.env` **não** deve ser commitado (já está no `.gitignore`). Segredos vão no painel do Render.

## 2. Opção A — Blueprint automático (recomendado)

O arquivo [`render.yaml`](./render.yaml) na raiz declara tudo: web service + banco Postgres.

1. Faça push de tudo para o repositório (incluindo `render.yaml` e a pasta `drizzle/`).
2. No dashboard do Render: **New + → Blueprint** → escolha o repositório → **Apply**.
3. O Render cria:
   - **Web service `pontofacil`** (Node, plano free) com build `npm ci --include=dev && npm run build`
     e start `npx drizzle-kit migrate && npm start`;
   - **Postgres `pontofacil-db`** (plano free) na mesma região, com `ipAllowList: []`
     (só aceita conexões da rede interna — mais seguro);
   - a variável `DATABASE_URL` ligada automaticamente via `fromDatabase` (URL interna).
4. Preencha no dashboard as variáveis marcadas com `sync: false`: `ADMIN_PASSWORD` e `DEMO_PASSWORD`
   (use senhas fortes — são as credenciais iniciais do admin e do funcionário demo).
   `SESSION_SECRET` é gerado automaticamente (`generateValue: true`).
5. Aguarde o build. O primeiro deploy cria o schema (migrações), faz o seed das contas demo
   e sobe o servidor. A URL pública aparece no topo do serviço: `https://pontofacil.onrender.com`.

> Cada push na branch `main` dispara redeploy automático (`autoDeployTrigger: commit`).

## 3. Opção B — Configuração manual pelo dashboard

1. **Criar o banco:** *New + → PostgreSQL* → nome `pontofacil-db`, região `oregon`, plano `free`
   (ou `basic-256mb`+ para produção). Em **Settings → Connections**, copie a **Internal Database URL**.
2. **Criar o web service:** *New + → Web Service* → conecte o repositório, branch `main`.
   - Runtime: **Node** · Region: a mesma do banco · Plan: **free** (ou pago).
   - Build Command: `npm ci --include=dev && npm run build`
   - Start Command: `npx drizzle-kit migrate && npm start`
   - Health Check Path: `/api/health`
3. **Variáveis de ambiente** (Environment → Add):

   | Chave | Valor | Observação |
   |---|---|---|
   | `NODE_ENV` | `production` | |
   | `DATABASE_URL` | Internal Database URL do passo 1 | segredo — marque como secret |
   | `SESSION_SECRET` | gere um aleatório (ex.: `openssl rand -hex 32`) | troca invalida sessões existentes |
   | `APP_TZ` | `America/Sao_Paulo` | fuso dos cálculos de dia/mês |
   | `NEXT_PUBLIC_APP_TZ` | `America/Sao_Paulo` | **precisa existir no build** (fica no bundle do cliente) |
   | `ADMIN_EMAIL` | `admin@pontofacil.app` | conta admin inicial (criada pelo seed) |
   | `ADMIN_PASSWORD` | senha forte sua | |
   | `DEMO_EMAIL` | `maria@pontofacil.app` | conta funcionário demo |
   | `DEMO_PASSWORD` | senha sua | |

4. **Create Web Service** e aguarde o deploy.

## 4. O que acontece no primeiro deploy

1. `npm ci --include=dev && npm run build` — instala deps (com dev, necessário pro build
   mesmo com `NODE_ENV=production`) e gera o build de produção.
2. `npx drizzle-kit migrate` — aplica as migrações de `drizzle/` no Postgres (idempotente,
   tracked na tabela `__drizzle_migrations`). Para criar novas migrações no futuro:
   `npx drizzle-kit generate --name descricao` (local, com `.env` apontando pro banco) e commite.
3. `npm start` — sobe o `next start` na porta `PORT` que o Render injeta (o Next lê `PORT`
   e faz bind em `0.0.0.0` sozinho — não precisa configurar nada).
4. No start do servidor, `src/instrumentation.ts` cria as contas demo (admin + maria) com
   batidas de exemplo, **somente se não houver usuários** (idempotente).
5. O health check em `/api/health` valida a conexão com o banco — o Render só troca o tráfego
   pro novo deploy quando ele responde `{"ok":true}`.

## 5. Verificação pós-deploy

- Abra `https://<seu-servico>.onrender.com` → deve redirecionar para `/login`.
- Entre com `ADMIN_EMAIL` / `ADMIN_PASSWORD` → teste registrar entrada/pausa/saída,
  ver Histórico, Relatórios e a área Admin (criar usuário, editar batida com motivo).
- `/api/health` deve retornar `{"ok":true}`.
- Para testar como funcionário: `DEMO_EMAIL` / `DEMO_PASSWORD`.

## 6. Operação e produção

- **Domínio próprio:** Settings → Custom Domains → adicione `ponto.empresa.com`;
  o TLS (Let's Encrypt) é automático e renovado pelo Render.
- **Plano free (demo):** o web service **dorme após 15 min sem requisições** (~1 min para acordar);
  o banco Postgres free **expira em ~30 dias e não tem backup**. Para uso real, suba o web service
  para `0.5c-512mb` (ou maior) e o banco para `basic-256mb`+ (backup diário automático; planos
  maiores têm PITR). Altere o `plan:` no `render.yaml` ou no dashboard.
- **Região:** mantenha web service e banco na **mesma região** (rede privada, latência baixa).
- **Backups:** nos planos pagos de Postgres, backups automáticos; também dá para agendar
  `pg_dump` num Cron Job do Render apontando pro banco.
- **Escala:** aumente o plano verticalmente ou ajuste `scaling.minInstances/maxInstances`
  (requer workspace Pro para autoscaling). O app é stateless entre requisições (sessões ficam no
  Postgres), então múltiplas instâncias funcionam.
- **Logs e métricas:** aba *Logs* do serviço (streaming em tempo real); métricas de CPU/memória/rede
  no painel. Rollback: *Deploys* → escolha um deploy anterior → *Rollback*.
- **Segurança já aplicada:** cookie de sessão `httpOnly` + `Secure` em produção + `SameSite=Lax`;
  senhas com scrypt+salt; apenas o hash do token fica no banco; `SESSION_SECRET` e senhas nunca
  vão pro git (`sync: false` / `generateValue`); banco com `ipAllowList: []` (só rede interna);
  edição de batidas exige admin + motivo; validação de sequência e de horários no servidor.

## 7. Troubleshooting comum

| Sintoma | Causa provável | Solução |
|---|---|---|
| Build falha dizendo que falta variável `NEXT_PUBLIC_*` | variável só no runtime | declare no `envVars` do `render.yaml` (fica disponível no build) |
| "No open ports detected" / health check falha | app não fez bind em `0.0.0.0:$PORT` | não se aplica aqui (`next start` já faz), mas jamais hardcode porta |
| `drizzle-kit migrate` falha no start | `DATABASE_URL` ausente/errada | confira `fromDatabase` ou a env var no painel |
| 401 em tudo após redeploy | `SESSION_SECRET` mudou | não altere o segredo; se mudou, basta logar de novo |
| Banco inacessível de fora | `ipAllowList: []` | adicione seu IP em *Settings → Inbound IP rules* do Postgres (só se precisar de acesso externo) |
| Primeiro acesso lento | plano free acordando | normal no free; no plano pago não acontece |

## 8. Resumo dos comandos

```bash
# desenvolvimento local
cp .env.example .env        # ajuste os valores
npx drizzle-kit push         # ou: npx drizzle-kit migrate (usa drizzle/)
npm run dev                  # http://localhost:3000

# nova migração de schema (depois de editar src/db/schema.ts)
npx drizzle-kit generate --name minha_mudanca
# aplique no banco local e commite a pasta drizzle/
npx drizzle-kit migrate

# produção local
npm run build && npm start

# deploy no Render: commite e faça push (Blueprint) — ou siga a Opção B
```
