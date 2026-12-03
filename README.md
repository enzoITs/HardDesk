# HDTI - Help Desk de TI com controle de SLA

Sistema web para abertura, atendimento e acompanhamento de chamados de TI. O prazo de cada chamado é calculado em horas úteis
(segunda a sexta, 07h às 18h, fuso America/Sao_Paulo), com pausas, alertas de 80% e de vencimento, fechamento automático,
reabertura, base de conhecimento e painel de SLA com exportação CSV.

Stack: Node 24, TypeScript, Express 5, Knex, PostgreSQL 15+, React + Vite, Vitest e Playwright.

## Documentação

| Arquivo | Conteúdo |
|---|---|
| `docs/HDTI_documento_tecnico.md` | Documento técnico (regras de negócio, §5; perfis, §6) |
| `docs/PLANO.md` | Plano de implementação em 8 encontros |
| `PREMISSAS.md` | Decisões tomadas onde a especificação era omissa, com status |
| `docs/rastreabilidade.csv` | Requisito, tarefa, tela, rota, teste e status |
| `docs/fluxograma.md`, `docs/der.md` | Ciclo de vida do chamado e modelo de dados |
| `docs/manual.md` | Manual do usuário, por perfil |
| `docs/apresentacao/` | Roteiro da apresentação |

## Instalação

Requisitos: Node 24+, npm, PostgreSQL 15+ (cliente `psql` e `pg_ctl` no PATH se usar o banco local do projeto).

```bash
npm install
cp .env.example .env
```

### Banco de dados

Opção 1, Postgres privado do projeto (sem sudo, na porta 54329, dados em `.pg/`):

```bash
npm run pg:start      # cria o cluster, os bancos hdti e hdti_test e sobe o servidor
```

Opção 2, um Postgres seu: crie os bancos `hdti` e `hdti_test` e ajuste `DATABASE_URL` e `DATABASE_URL_TEST` no `.env`.

Criar as tabelas e os dados de teste (apaga tudo e recria; pode rodar quantas vezes quiser):

```bash
npm run db:reset                # banco hdti
DATABASE_URL=$DATABASE_URL_TEST npm run db:reset   # banco hdti_test (os testes também recriam sozinhos)
```

### Variáveis do `.env`

| Variável | Padrão | Uso |
|---|---|---|
| `DATABASE_URL` | `postgres://hdti@127.0.0.1:54329/hdti` | banco da aplicação |
| `DATABASE_URL_TEST` | `.../hdti_test` | banco dos testes |
| `SESSION_SECRET` | `troque-em-producao` | trocar em produção |
| `APP_BASE_URL` | `http://localhost:3000` | base dos links enviados por e-mail |
| `PORT` | `3000` | porta do servidor |
| `TZ_NEGOCIO` | `America/Sao_Paulo` | fuso das horas úteis e do número do chamado |
| `UPLOAD_DIR`, `UPLOAD_MAX_BYTES` | `./storage/uploads`, 5 MB | anexos (PDF, JPG, PNG) |
| `MAIL_MODE` | `console` | e-mails simulados no log do servidor |
| `LOGIN_MAX_TENTATIVAS`, `LOGIN_BLOQUEIO_MINUTOS` | 5, 15 | bloqueio por tentativas |
| `RECUPERACAO_VALIDADE_MINUTOS` | 60 | validade do link de recuperação |

## Executar

Desenvolvimento (API em `localhost:3000` e interface com recarga em `localhost:5173`):

```bash
npm run dev          # API
npx vite             # interface (em outro terminal; repassa /api para a API)
```

Uso normal (uma só porta):

```bash
npm run build:web    # gera dist/web
npm start            # API + interface em http://localhost:3000
```

### E-mail simulado

Nenhum e-mail real é enviado. Com `MAIL_MODE=console`, cada mensagem (senha provisória, link de recuperação) aparece no log do
servidor, com o destinatário mascarado. O link de recuperação tem a forma `http://localhost:3000/recuperar/<token>` e vale uma vez.

### Perfis de teste (dados do `db/seed.sql`)

A senha de todos é **`Senha@123`**.

| Perfil | E-mail | O que faz |
|---|---|---|
| Administrador (ADM) | `admin@hdti.test` | setores, usuários, catálogo, inventário e parâmetros de SLA |
| Usuário (USU) | `usuario@hdti.test` (Financeiro), `usuario2@hdti.test` (Comercial, Filial Rio) | abre e acompanha os próprios chamados |
| Técnico N1 | `n1@hdti.test` | fila N1, atendimento, escalonamento, artigos |
| Técnico N2 | `n2@hdti.test` | fila N2, atendimento, prioridade e redistribuição |
| Coordenador (COO) | `coord@hdti.test` | tudo de TI, aprova artigos e serviços, painel |
| Gestor de setor (GES) | `gestor@hdti.test` (Financeiro), `gestor2@hdti.test` (Comercial) | aprova pedidos do setor e vê o painel do setor |

## Testes

```bash
npm run typecheck       # tsc
npm run test:unit       # regras puras: horas úteis, prioridade, SLA, máquina de estados, reabertura, relógio
npm run test:integration  # API + banco hdti_test: permissões (6 perfis x rotas), escopo, concorrência, jobs, painel, CSV
npm test                # os dois anteriores
npm run test:e2e        # Playwright: critérios 1 a 8 e o roteiro de cada perfil
```

Os testes de integração e2e precisam do Postgres no ar (`npm run pg:start`). O `test:e2e` compila a interface, recria o banco
`hdti_test`, sobe o servidor na porta 3100 e controla o relógio por um arquivo (`RELOGIO_ARQUIVO`), de modo que "esperar 72 horas"
leva um segundo. Os e-mails simulados vão para `.pg/e2e/emails.jsonl`. Na primeira vez, instale o navegador com
`npx playwright install chromium`; sem internet, aponte para um Chromium existente com `PLAYWRIGHT_CHROMIUM_PATH=/caminho/chrome`.

## Estrutura

```
db/            schema.sql, migrations/, seed.sql
scripts/       db-reset.ts, pg.sh, e2e-preparar.ts
src/server/    routes -> services -> repositories (Knex) ; policies/ (permissões) ; lib/ (relógio, horas úteis, erros, e-mail)
src/web/       React: pages/ (telas), api.ts (cliente com CSRF), ui.tsx (roteador e componentes)
tests/         unit/, integration/, e2e/
docs/          documento técnico, plano, fluxograma, DER, manual, apresentação
```

Regras que valem em todo o código: serviços recebem um `Relogio` injetável (nada de `new Date()` solto, há teste que garante);
permissões ficam em um mapa único (`src/server/policies/permissoes.ts`) e escopo de dados no repositório; fora do escopo a resposta
é 404; alterações de chamado usam versão otimista (409 quando a tela está desatualizada); erros seguem
`{ "erro": { "codigo", "mensagem", "campos" } }`.

## Divisão de tarefas

Responsáveis ficam na coluna `responsavel` de `docs/rastreabilidade.csv` ("a definir" até a equipe atribuir nomes).
