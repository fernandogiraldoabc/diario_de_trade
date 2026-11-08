# Plataforma de Cursos

Plataforma de aprendizado online onde instrutores (admins) publicam cursos com módulos e materiais (PDFs, formulários, checklists), e alunos se matriculam e acompanham o progresso.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — rodar o servidor API (porta 8080)
- `pnpm --filter @workspace/cursos run dev` — rodar o frontend (porta 23603)
- `pnpm run typecheck` — typecheck completo em todos os pacotes
- `pnpm run build` — typecheck + build de todos os pacotes
- `pnpm --filter @workspace/api-spec run codegen` — regenerar hooks e schemas Zod do spec OpenAPI
- `pnpm --filter @workspace/db run push` — aplicar mudanças de schema no banco (só dev)
- Required env: `DATABASE_URL` — string de conexão Postgres; quando configurado, `SHARED_DATABASE_URL` tem prioridade para usar o mesmo banco em dev e produção

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Auth: Replit Auth (OpenID Connect com PKCE) + sessões em PostgreSQL
- Armazenamento de arquivos: Replit Object Storage (GCS) para PDFs
- Validação: Zod (zod/v4), drizzle-zod
- API codegen: Orval (do spec OpenAPI)
- Frontend: React + Vite + TailwindCSS + React Query
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — spec OpenAPI (source of truth)
- `lib/db/src/schema/` — schema do banco (Drizzle)
  - `auth.ts` — tabelas users e sessions (Replit Auth)
  - `courses.ts` — tabelas courses, modules, materials, enrollments, progress, form_responses, checklist_responses
- `artifacts/api-server/src/routes/` — rotas da API
- `artifacts/cursos/src/` — frontend React

## Architecture decisions

- O primeiro usuário a fazer login vira admin automaticamente
- PDFs são armazenados no Object Storage (GCS) com presigned URLs — nunca passam pelo backend
- Formulários e checklists têm estrutura JSON armazenada na coluna `content` da tabela materials
- Sessions são armazenadas no PostgreSQL (não em memória)
- O papel e a exigência de troca de senha são consultados no banco a cada requisição autenticada; a cópia da sessão não é a fonte de autoridade.
- O protótipo usa `SHARED_DATABASE_URL` como conexão canônica quando essa secret existe; dev e produção compartilham os mesmos dados

## Product

- **Alunos:** se matriculam em cursos, acessam materiais sequencialmente, marcam progresso, respondem formulários e checklists
- **Admins:** criam cursos com módulos e materiais, publicam cursos, acompanham alunos e progresso
- **Materiais suportados:** PDF (upload direto para GCS), Formulário (campos configuráveis), Checklist (itens marcáveis)
- **Biblioteca PA:** acervo global para usuários autenticados, independente de matrículas. Administradores e tutores têm as mesmas permissões sobre todo o acervo. Seu vocabulário deve permanecer separado das tags do Analista x Operador, cursos e diário de trades.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Sempre rodar codegen após mudar `lib/api-spec/openapi.yaml`
- O primeiro usuário a logar via Replit Auth vira admin — em produção, faça login antes dos alunos
- PDFs são servidos via `/api/storage/objects/<objectPath>`
- Não usar `console.log` no servidor — usar `req.log` nas rotas ou `logger` fora de contexto de request
- Como dev e produção compartilham o banco neste protótipo, tratar testes, exclusões, mudanças de papel e alterações de schema como operações produtivas
- Rollback do banco compartilhado: remover a secret `SHARED_DATABASE_URL` do escopo compartilhado para voltar ao fallback `DATABASE_URL` separado de cada ambiente; verificar os dados antes de publicar novamente
- Não executar `pnpm --filter @workspace/db run push` enquanto `SHARED_DATABASE_URL` estiver configurada sem revisar o impacto, pois a migration pode atingir o banco usado pelo app publicado
- Para instalar as tabelas de PA, usar `node lib/db/migrate-price-action.mjs`: migração aditiva e restrita às novas tabelas, índices e gatilhos de PA; o post-merge não executa mais um diff global do banco.
- Para instalar os campos de senha temporária e a auditoria, usar `node lib/db/migrate-temporary-password.mjs`; não altera senhas de contas existentes. Procedimento e testes em `artifacts/api-server/PASSWORD_RECOVERY.md`.
- `pnpm --filter @workspace/api-server run test:pa` valida PA em schema temporário separado, com contas e arquivos sintéticos; remove o schema e arquivos ao terminar.
- Comparativo semanal: migração aditiva `node lib/db/migrate-weekly-comparison.mjs`; testes isolados `pnpm --filter @workspace/api-server run test:comparison`. Regras e OCR em `artifacts/api-server/WEEKLY_COMPARISON.md`.
- Tempo real: migração aditiva `node lib/db/migrate-real-time.mjs`; testes isolados `pnpm --filter @workspace/api-server run test:real-time`. Permissões e histórico em `artifacts/api-server/REAL_TIME.md`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See the `replit-auth` skill for auth configuration
- See the `object-storage` skill for file storage setup
