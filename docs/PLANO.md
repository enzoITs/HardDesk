# Plano de implementação — HDTI (Help Desk de TI com controle de SLA)

## Contexto

A equipe precisa de um plano executável encontro a encontro (seção 12 do documento técnico), sem reler o documento inteiro a cada tarefa. Este plano foi montado somente a partir de `HDTI_documento_tecnico.md` (único arquivo do projeto). Nada foi implementado. Após aprovação, este conteúdo será salvo em `docs/PLANO.md`.

Convenções do plano:
- `§N` = seção do documento técnico. `Cn` = critério de aceite n (seção 12 da especificação). `Ex-Tyy` = encontro x, tarefa yy.
- Uma tarefa = um commit. Mensagem: `<requisito>: <descrição>` (§0). Quando não houver código de requisito, cite a seção: `§5.6: controle de versão ao assumir`.
- Toda tarefa termina com: testes passando e `db:reset` rodando do zero (§0).
- Regra de negócio só em `services/` (ou função pura em `lib/`); rota só chama serviço; repositório sem regra, mas com filtro de escopo obrigatório (§2, §5.10).

---

## 1. Resumo da leitura

1. Existe apenas `HDTI_documento_tecnico.md`, na raiz (não em `docs/`). Não há `docs/`, `PREMISSAS.md`, `README.md`, código nem repositório Git.
2. A especificação de requisitos (que prevalece em conflito) **não foi encontrada**. Dela dependem: texto dos 8 critérios de aceite, testes 1–10 do encontro 3 e 1–11 do encontro 4, nomes/tipos de colunas (seção 9 da especificação), lista completa de RF/RNF e telas.
3. O documento técnico cobre stack, camadas, convenções de dados, regras RN01–RN11 (parcial), máquina de estados, permissões, segurança, esboço de API, testes e a ordem dos encontros.
4. Requisitos citados: RF07, RF16, RF18; RN01–RN05, RN07–RN09, RN11; RNF01, RNF06, RNF08, RNF09; T01, T10. RN06, RN10, demais RF/RNF/T: não encontrados.
5. Consequência: o plano cobre tudo que o documento define e marca como "pendente L01/L02/L03" o que só a especificação pode fechar.

---

## 2. Tabela de rastreabilidade

Colunas de `docs/rastreabilidade.csv` (§14: requisito, tela, rota, teste, responsável, status), acrescidas de **origem, encontro e tarefa** pedidas para este plano. Responsável = "a definir no E1". Status inicial = "planejado".

### 2.1 Requisitos com código

| Requisito | Origem | Encontro | Tarefa | Tela | Rota | Teste | Resp. | Status |
|---|---|---|---|---|---|---|---|---|
| RN01 matriz de prioridade | §5.1, §3.1 | E2, E5 | E2-T03 (tabela+seed), E5-T02 | Abrir chamado | `POST /api/chamados` | unit `prioridade.test.ts` (12 células) | a definir | planejado |
| RN02 prazos de SLA (próprio x parâmetro) | §5.2 | E4, E5 | E4-T04, E5-T03 | Parâmetros SLA; Abrir chamado | `GET/PUT /api/parametros-sla`; `POST /api/chamados` | unit `sla.test.ts`; integ `parametros-sla.test.ts` | a definir | planejado |
| RN03 horas úteis, 1ª resposta, resolução, pausas | §5.3, §5.4 | E5, E6, E7 | E5-T01, E6-T01, E6-T04, E7-T01 | Detalhe do chamado | `/transicoes`, `/pausar`, `/retomar` | unit `datas-uteis.test.ts`; e2e C3 | a definir | planejado |
| RN04 alertas 80% e vencido | §5.5, §3.1, §9 | E6 (L22) | E6-T09 | Notificações | job (sem rota) | integ `job-alertas.test.ts` | a definir | planejado |
| RN05 alteração de prioridade com justificativa | §5.1 | E5 | E5-T08 | Detalhe do chamado | `POST /transicoes` acao `alterar_prioridade` (L16) | integ `alterar-prioridade.test.ts` | a definir | planejado |
| RN07 / RN11 visibilidade por perfil (o documento não separa as duas) | §5.10 | E5, E6, E7 | E5-T06, E6-T07, E7-T05 | Listas e detalhes | `GET /api/chamados*`, `/mensagens`, `/artigos*` | integ `escopo-*.test.ts` | a definir | planejado |
| RN08 fechamento automático 72 h | §5.9 | E7 | E7-T04 | — | job | integ `job-fechamento.test.ts`; e2e C6 | a definir | planejado |
| RN09 reabertura (5 dias, 2 vezes, 3ª gera novo) | §5.8, §3.1 | E7 | E7-T02 | Detalhe do chamado | `POST /api/chamados/:id/reabrir` | unit `reabertura.test.ts`; integ `reabrir.test.ts` | a definir | planejado |
| RF07 notificação no sistema obrigatória | §9, §5.7 | E5, E6 | E5-T07, E6-T08 | Notificações | `GET /api/notificacoes` (L24) | integ `notificacao.test.ts` | a definir | planejado |
| RF16 fechamento/resolução automáticos | §5.9 | E7 | E7-T04 | — | job | integ `job-fechamento.test.ts` | a definir | planejado |
| RF18 / T10 painel de SLA + CSV | §10 | E7 | E7-T06, E7-T07 | Painel | `GET /api/painel/sla` (+ CSV, L27) | integ `painel.test.ts`, `painel-csv.test.ts` | a definir | planejado |
| RNF01 bcrypt custo 12 | §1, §7 | E3 | E3-T06 | Login | `POST /api/login` | integ `auth.test.ts` | a definir | planejado |
| RNF06 exclusão lógica | §3 | E2, E3, E4 | E2-T02, E3-T09, E3-T10, E4-T02/03 | Cadastros | `PATCH .../status` | integ `exclusao-logica.test.ts` | a definir | planejado |
| RNF08 LGPD (exposição mínima, logs) | §7 | E3 (+ todos) | E3-T11 | Todas | todas | integ `lgpd-serializacao.test.ts` | a definir | planejado |
| RNF09 upload 5 MB, PDF/JPG/PNG | §7 | E6 (L23) | E6-T07 | Mensagens | `POST /mensagens` (multipart), `GET /api/anexos/:id` | integ `anexos.test.ts` | a definir | planejado |
| T01 token de recuperação | §3.1, §7 | E2, E3 | E2-T02, E3-T07 | Recuperar senha | `POST /api/recuperacao`, `/recuperacao/:token` | integ `recuperacao.test.ts` | a definir | planejado |

### 2.2 Regras técnicas sem código de requisito (implementáveis)

| Regra | Origem | Encontro | Tarefa | Teste |
|---|---|---|---|---|
| Constraints e índices do modelo | §3, §4 | E2 | E2-T02, E2-T05 | integ `schema.test.ts` |
| Histórico somente INSERT | §4 | E2 | E2-T02 | integ `schema.test.ts` (UPDATE/DELETE falham) |
| Schema e seed do zero, 2× | §12 E2 | E2 | E2-T04, E2-T05 | script `db:reset` 2× + integ |
| Relógio injetável | §11.4 | E3 | E3-T02 | unit `relogio.test.ts` |
| Formato de erro e códigos HTTP | §8 | E3 | E3-T03 | integ `erros.test.ts` |
| Policies em tabela | §6 | E3 (+E4–E7) | E3-T04 | integ `permissoes.test.ts` (matriz completa) |
| Auditoria em todo cadastro | §11.2 | E3 (+E4) | E3-T05 | integ `auditoria.test.ts` |
| Bloqueio de login 5/15 min, mensagem genérica | §7 | E3 | E3-T06 | integ `auth.test.ts` |
| Sessão, cookie, CSRF, rate limit | §7 | E3 | E3-T06, E3-T08 | integ `sessao-csrf.test.ts` |
| Número CH-AAAA-NNNNNN com `FOR UPDATE` | §5.6, §3.1 | E5 | E5-T04 | integ `numero-chamado.test.ts` |
| Máquina de estados, 422 fora da tabela | §5.7 | E5, E6, E7 | E5-T05, E6-T02, E7-T01 | unit `maquina-estados.test.ts` |
| Versão otimista, 409 | §5.6 | E6, E7 | E6-T03, E7-T01 | integ `concorrencia.test.ts` |
| Filas N1/N2, pendências | §8 | E6 | E6-T05, E6-T10 | integ `filas.test.ts`, `pendencias.test.ts` |
| Base de conhecimento, sugestão, votos | §4, §5.10, §8 | E7 | E7-T05 | integ `artigos.test.ts` |
| Entregáveis (README, PREMISSAS, DER, CSV) | §14 | E1, E2, E8 | E1-T03/T04, E2-T01, E8-T04 | revisão |

### 2.3 Critérios de aceite (seção 12 da especificação)

| Critério | Conteúdo | Encontro | Tarefa | Teste (Playwright, dados do seed) |
|---|---|---|---|---|
| C1 | não encontrado (L02) | E5 | E5-T10 | `e2e/criterio-1.spec.ts` |
| C2 | não encontrado (L02) | E5 | E5-T10 | `e2e/criterio-2.spec.ts` |
| C3 | parcial: pausa recalcula `prazo_solucao` a partir da retomada (§5.4) | E6 | E6-T12 | `e2e/criterio-3.spec.ts` |
| C4 | não encontrado (L02) | E6 | E6-T12 | `e2e/criterio-4.spec.ts` |
| C5 | não encontrado (L02) | E6 | E6-T12 | `e2e/criterio-5.spec.ts` |
| C6 | parcial: fechamento em 72 h, teste altera `data_resolucao` no banco (§11.3) | E7 | E7-T09 | `e2e/criterio-6.spec.ts` |
| C7 | não encontrado (L02) | E7 | E7-T09 | `e2e/criterio-7.spec.ts` |
| C8 | não encontrado (L02) | E7 | E7-T09 | `e2e/criterio-8.spec.ts` |

Testes 1–10 do encontro 3 e 1–11 do encontro 4: **não encontrados** (L03). Os testes listados em E3 e E4 abaixo derivam do documento técnico e devem ser conferidos contra a especificação.

---

## 3. Plano por encontro

### Encontro 1 — Fluxograma e divisão de tarefas
**Objetivo:** pronto quando o fluxograma for validado e as premissas registradas (§12).
**Depende de:** nada.

| Tarefa | Commit | Arquivos |
|---|---|---|
| E1-T01 | `§14: estrutura inicial do repositório` — `git init`, `.gitignore`, mover o documento técnico para `docs/` | `docs/HDTI_documento_tecnico.md`, `.gitignore` |
| E1-T02 | `§5.7: fluxograma do ciclo de vida do chamado` (Mermaid `stateDiagram`, os 10 status e as 15 transições) | `docs/fluxograma.md` |
| E1-T03 | `§15: registro inicial de premissas` (todas as lacunas da seção 4 deste plano, status "a validar") | `PREMISSAS.md` |
| E1-T04 | `§14: rastreabilidade inicial` (seção 2 deste plano em CSV) | `docs/rastreabilidade.csv` |
| E1-T05 | `§14: divisão de tarefas e responsáveis` (preenche a coluna responsável) | `README.md` (esqueleto), CSV |

**Testes do "pronto":** não há teste automatizado. Verificação: checklist de revisão — cada linha da tabela §5.7 aparece como seta no fluxograma; estados finais marcados; docente valida; cada lacuna da seção 4 está em `PREMISSAS.md`.
**Riscos:** especificação ausente (L01) — pedir ao docente neste encontro; fluxograma divergir de §5.7.

### Encontro 2 — DER, schema, seed, protótipo
**Objetivo:** schema e seed rodam do zero, duas vezes seguidas (§12).
**Depende de:** E1 (premissas L05, L12, L15, L18, L29, L30 decididas ou adotadas como proposta).

| Tarefa | Commit | Arquivos |
|---|---|---|
| E2-T01 | `§14: DER em Mermaid` (inclui campos de §3.1, marcados) | `docs/der.md` |
| E2-T02 | `RNF06/T01: tabelas de cadastro` — `setor`, `usuario` (CHECK perfil §4, matrícula, índice `lower(email)`, `versao`, `tentativas_login`, `bloqueado_ate`), `token_recuperacao`, `log_auditoria`; e `RN03: tabelas de chamado` — `chamado` (campos §3.1, `versao`), `sequencia_chamado`, `chamado_historico` (trigger que bloqueia UPDATE/DELETE), `chamado_pausa`, `mensagem`, `anexo`, `notificacao`, `avaliacao`, `artigo_conhecimento`; colunas de exclusão lógica em todas as tabelas de negócio. Dividir em 2–3 commits por grupo. | `db/schema.sql` |
| E2-T03 | `RN01/RN02: catálogo, inventário e parâmetros` — `servico_catalogo` (UNIQUE categoria+subcategoria, CHECK `sla_proprio`), `ativo_ti` (UNIQUE patrimônio/série, CHECK garantia), `parametro_sla`, `matriz_prioridade` | `db/schema.sql` |
| E2-T04 | `§4: índices mínimos` (os 8 de §4) | `db/schema.sql` |
| E2-T05 | `§12: seed de teste` — 1 usuário por perfil (6) + 2º USU e 2º GES em outro setor/filial (para testes de escopo), setores, serviços com e sem `sla_proprio` e com/sem aprovação, ativos, `parametro_sla` (§5.2), `matriz_prioridade` (§5.1 proposta). Só dados fictícios; senha de teste com hash bcrypt pré-calculado. | `db/seed.sql` |
| E2-T06 | `§12: script db:reset e testes de schema` — `package.json` mínimo, Vitest, banco de teste; script roda schema+seed 2×. | `package.json`, `tests/integration/schema.test.ts` |
| E2-T07 | `§12: protótipo das telas` (login, abrir chamado, meus chamados, fila, detalhe, painel; demais conforme especificação) | `prototipo/` |

**Testes do "pronto":** `db:reset` executado duas vezes seguidas sem erro; `schema.test.ts`: cada CHECK/UNIQUE de §4 rejeita valor inválido; `UPDATE`/`DELETE` em `chamado_historico` falham; seed tem os 6 perfis.
**Riscos:** nomes de colunas da seção 9 da especificação desconhecidos (L01) — retrabalho de schema; enum de status com acento (L30); filial sem modelo definido (L18).

### Encontro 3 — Estrutura, auth, recuperação, perfis, setores, usuários, auditoria
**Objetivo:** testes 1–10 do encontro 3 passam (conteúdo: L03).
**Depende de:** E2 (tabelas de cadastro, seed, `db:reset`).

| Tarefa | Commit | Arquivos |
|---|---|---|
| E3-T01 | `§2: estrutura em camadas do servidor` (stack conforme L31; registrar no README) | `src/server/{routes,services,repositories,policies,validators,middleware,lib}/`, `.env.example` (§1) |
| E3-T02 | `§11.4: relógio injetável` — `Relogio.agora()`, `RelogioSistema`; em teste `RelogioFixo`/avançável | `src/server/lib/relogio.ts`, `tests/unit/relogio.test.ts` |
| E3-T03 | `§8: middleware de erros e validação` (formato `{erro:{codigo,mensagem,campos}}`, 400/401/403/404/409/422) | `middleware/erros.ts`, `validators/` |
| E3-T04 | `§6: tabela de permissões e middleware de autorização` — só as chaves deste encontro (`usuario.gerenciar`, `setor.gerenciar`); demais entram no seu encontro | `policies/permissoes.ts`, `middleware/autorizar.ts` |
| E3-T05 | `§11.2: serviço de auditoria` (grava em `log_auditoria` na mesma transação; sem dado pessoal completo) | `services/auditoria.ts`, `repositories/log-auditoria.ts` |
| E3-T06 | `RNF01: login com bcrypt 12, bloqueio 5/15 min e sessão` (mensagem genérica; cookie HttpOnly/SameSite=Lax/Secure em prod; 8 h / 30 d — L08) | `services/auth.ts`, `routes/auth.ts`, `lib/senha.ts` |
| E3-T07 | `T01: recuperação de senha por token` (32 bytes, SHA-256, 1 h, uso único; `MAIL_MODE=console`) e `trocar-senha` | `services/recuperacao.ts`, `lib/email.ts` |
| E3-T08 | `§7: CSRF e rate limit em login/recuperação` | `middleware/csrf.ts`, `middleware/rate-limit.ts` |
| E3-T09 | `RNF06: CRUD de setores com status lógico` (sigla maiúscula única → 409) | `services/setores.ts`, `routes/setores.ts` |
| E3-T10 | `RNF06: CRUD de usuários, status e redefinir senha` (senha provisória notificada §9; `versao` otimista §3.1) | `services/usuarios.ts`, `routes/usuarios.ts` |
| E3-T11 | `RNF08: serialização mínima por perfil` (nunca senha/hash; e-mail/telefone/matrícula só quando necessário) | `services/serializacao.ts` |
| E3-T12 | `§12: telas de login, recuperação, setores e usuários` | `src/web/` |

**Testes do "pronto" (derivados; conferir com L03):**
- unit: validators de setor/usuário (§11.1); bloqueio com relógio avançável.
- integ `auth.test.ts`: login correto; senha errada e e-mail inexistente têm a mesma resposta; 5ª falha bloqueia; libera após 15 min (relógio avançado); hash nunca retornado.
- integ `recuperacao.test.ts`: token só guardado como SHA-256; expira em 1 h; 2º uso falha.
- integ `sessao-csrf.test.ts`: flags do cookie; mutação sem token CSRF → 403; expiração 8 h / 30 d.
- integ `permissoes.test.ts`: 6 perfis × rotas de setores/usuários + anônimo (401). Matriz esperada escrita à mão a partir de §6, não importada do código (senão o teste é tautológico).
- integ `auditoria.test.ts`: criar/editar/status de setor e usuário geram `log_auditoria`.
- integ `exclusao-logica.test.ts`: "excluir" muda status, linha continua no banco.
- integ: sigla duplicada → 409; redefinir senha com `versao` antiga → 409.

**Riscos:** testes 1–10 reais podem divergir (L03); escolha de store de sessão (L08); `new Date()` escapando do relógio — revisão de código busca `new Date(` em `services/`.

### Encontro 4 — Catálogo, inventário, parâmetros de SLA
**Objetivo:** testes 1–11 do encontro 4 passam (conteúdo: L03).
**Depende de:** E3 (camadas, policies, auditoria, auth).

| Tarefa | Commit | Arquivos |
|---|---|---|
| E4-T01 | `§6: permissões de catálogo, inventário e parâmetros` (`catalogo.editar/consultar`, `inventario.editar`, `parametro_sla.editar`) | `policies/permissoes.ts` |
| E4-T02 | `RNF06: catálogo de serviços` — UNIQUE (categoria, subcategoria) → 409 (L09); `sla_proprio` exige os dois SLAs, solução > resposta (L10); campo de aprovação (L15) | `services/catalogo.ts`, `validators/servico.ts`, `routes/servicos.ts` |
| E4-T03 | `RNF06: inventário de ativos e transferência` (patrimônio/série únicos; garantia > aquisição; transferir conforme L36) | `services/ativos.ts`, `routes/ativos.ts` |
| E4-T04 | `RN02: parâmetros de SLA` (GET/PUT; solução > resposta; ordem entre prioridades conforme L11) | `services/parametros-sla.ts`, `routes/parametros-sla.ts` |
| E4-T05 | `RN01: edição da matriz de prioridade` — **somente se L06 = alternativa B** | `services/matriz-prioridade.ts` |
| E4-T06 | `§12: telas de catálogo, inventário e parâmetros` | `src/web/` |

**Testes do "pronto" (derivados; conferir com L03):** unit validators (serviço, ativo, parâmetros, ordem de prioridades); integ permissões 6 perfis × novas rotas; duplicidades → 409; violações de regra → 400 com `campos`; auditoria em cada alteração; status lógico.
**Riscos:** premissas 2, 3 e 4 do encontro 4 (L09–L11) mudarem a validação; semântica de "transferir ativo" (L36).

### Encontro 5 — Abertura, número, prioridade, prazos, aprovação, histórico
**Objetivo:** C1 e C2 passam.
**Depende de:** E2 (`matriz_prioridade`, `sequencia_chamado`, trigger do histórico), E3 (relógio, policies, auth), E4 (serviços e parâmetros de SLA).

| Tarefa | Commit | Arquivos |
|---|---|---|
| E5-T01 | `RN03: cálculo de prazo em horas úteis` — função pura `somarSegundosUteis(inicio, segundos, calendario)`; calendário recebe expediente, fuso e lista de feriados (vazia, L07) | `lib/datas-uteis.ts`, `tests/unit/datas-uteis.test.ts` |
| E5-T02 | `RN01: cálculo de prioridade` (consulta a matriz; função recebe a matriz) | `services/prioridade.ts` |
| E5-T03 | `RN02: cálculo dos prazos de resposta e solução` (`sla_proprio` ou `parametro_sla`; início conforme L14) | `services/sla.ts` |
| E5-T04 | `§5.6: número CH-AAAA-NNNNNN com FOR UPDATE` (ano no fuso de negócio, L33) | `repositories/sequencia-chamado.ts` |
| E5-T05 | `§5.7: máquina de estados — transições do encontro 5` (Aguardando aprovação→Novo/Reprovado; Novo→Cancelado); tabela de dados + 422 para o resto; perfis conforme L04/L19 | `services/maquina-estados.ts` |
| E5-T06 | `RN07/RN11: filtro de visibilidade de chamados no repositório` (USU, GES, N1/N2/COO; ADM conforme L17; fora do escopo → 404, L32) | `repositories/chamados.ts` |
| E5-T07 | `RF07: abertura de chamado com histórico e notificação` (uma transação: número, prioridade, prazos, status inicial, `chamado_historico`, `notificacao`) | `services/chamados.ts`, `routes/chamados.ts` |
| E5-T08 | `RN05: alteração de prioridade com justificativa` (grava histórico e auditoria; L16) | `services/chamados.ts` |
| E5-T09 | `§8: aprovação e transições via /transicoes` + permissão `chamado.abrir`, `chamado.aprovar_servico` | `routes/chamados.ts`, `policies/permissoes.ts` |
| E5-T10 | `§11.3: Playwright e critérios 1 e 2` + telas abrir, meus chamados, detalhe, aprovações | `tests/e2e/`, `src/web/` |

**Testes do "pronto":** e2e C1, C2 (conteúdo L02). Apoio: unit `datas-uteis`, `prioridade` (12 células), `sla`, `maquina-estados` (cada transição permitida + ≥1 proibida por estado); integ `numero-chamado` (concorrente), `escopo-chamados`, `alterar-prioridade`, `notificacao`, permissões das novas rotas.
**Riscos:** horas úteis (ver seção 5); início do SLA em chamado com aprovação (L14); aprovadores (L04).

### Encontro 6 — Filas, atendimento, mensagens, pausas, escalonamento, notificações, pendências
**Objetivo:** C3, C4 e C5 passam.
**Depende de:** E5 (abertura, máquina de estados, visibilidade, horas úteis, histórico/notificação).

| Tarefa | Commit | Arquivos |
|---|---|---|
| E6-T01 | `RN03: segundos úteis entre dois instantes` (inverso de E5-T01, para pausa) | `lib/datas-uteis.ts` |
| E6-T02 | `§5.7: transições do encontro 6` (Novo→Em atendimento grava `data_primeira_resposta` só na 1ª vez; →Aguardando usuário/terceiro; →Escalado N2; Escalado N2→Em atendimento; retomadas) com campos obrigatórios | `services/maquina-estados.ts` |
| E6-T03 | `§5.6: controle de versão em assumir, transferir e escalar` (`UPDATE ... WHERE versao`; 0 linhas → 409 com a mensagem de §5.6) | `repositories/chamados.ts` |
| E6-T04 | `RN03: pausa e retomada com recálculo do prazo de solução` (L20, L21) | `services/pausas.ts`, `routes/pausas.ts` |
| E6-T05 | `§8: filas N1 e N2` (ordenação por prazo) | `services/filas.ts`, `routes/filas.ts` |
| E6-T06 | `§6: assumir, escalar e redistribuir` (`chamado.assumir`, `chamado.escalar`, `chamado.redistribuir`; L19) | `services/chamados.ts`, `policies/permissoes.ts` |
| E6-T07 | `RN07/RN11: mensagens com nota interna oculta` + `RNF09: anexos` (5 MB, magic bytes, nome aleatório fora da pasta pública, rota autorizada; L23) | `services/mensagens.ts`, `lib/storage.ts`, `repositories/mensagens.ts` |
| E6-T08 | `RF07: notificação ao próximo responsável e rota de leitura` (L24) | `services/notificacoes.ts`, `routes/notificacoes.ts` |
| E6-T09 | `RN04: job de alertas de SLA idempotente` (chamado diretamente em teste; L22) | `services/job-alertas.ts` |
| E6-T10 | `§8: minhas pendências` (L25) | `services/pendencias.ts` |
| E6-T11 | `§12: telas de fila, atendimento, mensagens, pendências e notificações` | `src/web/` |
| E6-T12 | `§11.3: critérios 3, 4 e 5` | `tests/e2e/` |

**Testes do "pronto":** e2e C3 (pausa recalcula prazo), C4, C5 (L02). Apoio: unit transições novas e "pausa no meio" (§11.1); integ `concorrencia` (dois assumir simultâneos → um 200, um 409), `escopo-mensagens` (USU/GES não recebem `interna` em nenhuma rota), `anexos` (6 MB → 400; `.png` com conteúdo de texto → 400; outro USU → 404), `job-alertas` (rodar 2× gera 1 notificação), `filas`, `pendencias`, permissões.
**Riscos:** recálculo da pausa (L21); flags de alerta para dois prazos (L22); concorrência só testável com banco real.

### Encontro 7 — Resolução, avaliação, fechamento, reabertura, conhecimento, painel
**Objetivo:** C6, C7 e C8 passam.
**Depende de:** E6 (atendimento, versão, pausas, notificações), E5 (função de abertura, reaproveitada na reabertura).

| Tarefa | Commit | Arquivos |
|---|---|---|
| E7-T01 | `RN03: resolução com solução, causa e tempo gasto` (grava `data_resolucao`; versão otimista) + transições Resolvido→Fechado/Reaberto, Reaberto→Em atendimento | `services/maquina-estados.ts`, `services/chamados.ts` |
| E7-T02 | `RN09: reabertura com limite de 5 dias e 2 vezes` (3ª tentativa: novo chamado com `chamado_origem_id` pela mesma função de abertura do E5; original → Fechado; uma transação) | `services/reabertura.ts` |
| E7-T03 | `§8: avaliação do atendimento` (`chamado.avaliar`; leva a Fechado; L37) | `services/avaliacao.ts` |
| E7-T04 | `RN08/RF16: jobs de fechamento em 72 h e resolução após 3 dias úteis` (independentes; idempotentes; L26) | `services/job-fechamento.ts` |
| E7-T05 | `RN07/RN11: base de conhecimento` (criar N1/N2, aprovar COO, `interno` oculto para USU/GES, sugestão por título com `unaccent`, votos em transação; L27) | `services/artigos.ts`, `routes/artigos.ts` |
| E7-T06 | `RF18: painel de SLA por consulta` (% resposta/solução, vencidos, volume, satisfação, resolução no 1º nível; filtros; escopo L28) | `repositories/painel.ts`, `services/painel.ts` |
| E7-T07 | `T10: exportação CSV do painel` (mesmo filtro, `;`, UTF-8 com BOM, cabeçalho em português) | `services/painel-csv.ts` |
| E7-T08 | `§12: telas de resolução, avaliação, artigos e painel` | `src/web/` |
| E7-T09 | `§11.3: critérios 6, 7 e 8` (C6 altera `data_resolucao` no banco) | `tests/e2e/` |

**Testes do "pronto":** e2e C6, C7, C8. Apoio: unit `reabertura` (dia 5 permitido, dia 5 + 1 s negado, 0/1 reaberturas ok, 2 → novo chamado); integ `job-fechamento` (71h59 nada; 72h fecha com `fechado_automaticamente = true`; 2ª execução não altera; Aguardando usuário após 3 dias úteis → Resolvido), `artigos` (interno invisível em lista, detalhe e sugestão para USU/GES; votos concorrentes somam certo), `painel` (valores conhecidos do seed), `painel-csv` (BOM, `;`), resolver com versão antiga → 409.
**Riscos:** maior carga do semestre (6 frentes); sugerir dividir E7 em duplas: (resolução/avaliação/reabertura/jobs) e (artigos/painel).

### Encontro 8 — Ciclo completo, README, manual, apresentação
**Objetivo:** roteiro completo passa com cada perfil.
**Depende de:** E1–E7.

| Tarefa | Commit | Arquivos |
|---|---|---|
| E8-T01 | `§11.3: roteiro ponta a ponta por perfil` (6 perfis, do login ao fechamento) | `tests/e2e/roteiro-*.spec.ts` |
| E8-T02 | `§11.2: matriz de permissões completa` (todas as chaves de §6 × 6 perfis × rotas) | `tests/integration/permissoes.test.ts` |
| E8-T03 | `§14: README` (instalação, `.env`, banco, testes, e-mail simulado, perfis e senha de teste) | `README.md` |
| E8-T04 | `§14: PREMISSAS e rastreabilidade finais` (status de cada premissa; CSV com teste e status reais) | `PREMISSAS.md`, `docs/rastreabilidade.csv` |
| E8-T05 | `§12: manual do usuário e apresentação` | `docs/manual.md`, `docs/apresentacao/` |

**Testes do "pronto":** suíte completa (unit + integ + e2e) verde partindo de `db:reset`; C1–C8 verdes; histórico Git com commits de todos.
**Riscos:** regressões acumuladas — rodar a suíte inteira no fim de cada encontro desde o E3.

### Desafios opcionais (fora da sequência)

| Desafio | Origem | Onde encaixa | Teste |
|---|---|---|---|
| Feriados no SLA | §13, §5.3, §3.1 | migração da tabela `feriado`; o serviço passa a lista ao calendário de `datas-uteis` (assinatura já aceita feriados desde E5-T01). Se L07 virar obrigatório, entra no E5. | unit: feriado no meio do prazo; feriado em sexta empurra para segunda |
| Abertura por e-mail (`.eml`) | §13 | após E5; usa a mesma função de abertura, sem rota paralela de criação | integ: `.eml` de remetente conhecido gera chamado; desconhecido → 422 |

---

## 4. Lacunas para PREMISSAS.md

Todas com status **"a validar"**. Formato: origem, questão, alternativas A/B, recomendação (vira a "proposta" em `PREMISSAS.md`).

| ID | Origem | Questão | A | B | Recomendação |
|---|---|---|---|---|---|
| L01 | §0, cabeçalho | Especificação ausente (seção 9 de colunas, RF/RNF/T completos, telas; RN07 x RN11 não separáveis) | Obter a especificação antes do E2 | Seguir só o documento técnico e ajustar depois | A — bloqueia schema e critérios |
| L02 | §11.3, §12 | Texto dos critérios C1–C8 | Copiar da especificação | Redigir proposta pelo escopo do encontro e validar | A; B só se o docente não fornecer |
| L03 | §12 | Testes 1–10 (E3) e 1–11 (E4) | Copiar da especificação | Usar os testes derivados deste plano | A; B como base provisória |
| L04 | §5.7, §6, §15.2 | Aprovadores: §5.7 diz Gestor; §6 dá `aprovar_servico` a GES e COO; Reprovado diz "Gestor / TI" | GES e COO aprovam e reprovam | Só GES aprova; GES e COO reprovam | A — sugerida pelo próprio §5.7 |
| L05 | §5.1, §15.1 | Matriz impacto × urgência é proposta | Adotar a proposta de §5.1 no seed | Fixar só "filial + Alta = Crítica" e aguardar o docente | A — tabela permite trocar sem código |
| L06 | §3.1, §8 | "Matriz editável": quem edita e por qual rota (não há rota em §8) | Só seed/migração | Rota `PUT /api/matriz-prioridade` com `parametro_sla.editar` no E4 | A até validar (não cria escopo novo) |
| L07 | §5.3, §13, §15.3 | Feriados entram no SLA? | Opcional; calendário recebe lista vazia | Obrigatório no E5 | A — assinatura já preparada |
| L08 | §7, §15.7 | Sessão: duração e armazenamento | 8 h / 30 d, sessão em tabela Postgres | 8 h / 30 d, sessão em memória | A — sobrevive a reinício, permite invalidar |
| L09 | §4, §15.4 | Subcategoria única | Por categoria | Na base inteira | A — já em §4 |
| L10 | §4, §15.5 | Solução > resposta | Estritamente maior | Maior ou igual | A — já em §4 |
| L11 | §15.6 | Ordem entre prioridades nos SLAs | Exigir Crítica ≤ Alta ≤ Média ≤ Baixa em resposta e solução | Sem ordem obrigatória | A |
| L12 | §3.1, §15.8 | Campos que a especificação não lista | Adotar todos de §3.1 | Adotar só os usados até o encontro | A — evita migração por encontro |
| L13 | §5.8, §15.9 | 3ª reabertura | Novo chamado vinculado, original Fechado | Bloquear com 422 | A — padrão do documento |
| L14 | §5.2, §5.7 | Quando começa o SLA de chamado que exige aprovação | Na aprovação (entrada em Novo) | Na abertura | A — espera de aprovação não é tempo da TI |
| L15 | §5.7 | Campo que indica serviço com aprovação (não listado) | `servico_catalogo.exige_aprovacao` booleano | Regra por categoria | A |
| L16 | §5.1 (RN05) | Alteração de prioridade: quem, por qual rota, recalcula prazos? | Ação `alterar_prioridade` em `/transicoes`, N1/N2/COO, prazos recalculados desde a abertura | Rota própria, prazos mantidos | A — auditoria centralizada (§8) |
| L17 | §5.10, §6 | Escopo de ADM sobre chamados (não listado) | ADM vê só os próprios (como USU) | ADM vê todos | A — menor privilégio (RNF08) |
| L18 | §5.10, §4 | Modelo de filial e "setor do chamado" | Gravar `setor_id` e `filial` no chamado na abertura | Derivar do solicitante por junção | A — estável se o usuário mudar de setor |
| L19 | §5.7 × §6 | Conflitos de perfil: escalar (§5.7 só N1; §6 N1/N2), assumir (§6 inclui COO), cancelar "Usuário / TI" | Permitir a interseção de §6 e §5.7 | Seguir só §6 | A — a mais restritiva |
| L20 | §8 × §5.7 | `/pausar` e `/retomar` x transições | Rotas delegam ao mesmo serviço de transição | Só `/transicoes` | A — mantém a API de §8 com uma regra |
| L21 | §5.4, §3.1 | Recálculo após pausa | Novo prazo = `somarSegundosUteis(retomada, segundosUteisEntre(inicio_pausa, prazo_anterior))`; `segundos_pausados` corridos, para relatório | Prazo anterior + segundos corridos pausados | A — B erra quando a pausa cruza noite ou fim de semana |
| L22 | §5.5, §3.1 | Alertas: encontro, base dos 80%, qual prazo, qual coordenador | E6; 80% em horas úteis do prazo vigente (resposta enquanto Novo, solução depois), flags zeradas na troca de fase; todos os COO ativos | Só prazo de solução | A |
| L23 | §7, RNF09 | Em que encontro entram anexos e rota (não em §8) | E6, nas mensagens; `GET /api/anexos/:id` | E5, na abertura | A — depende da visibilidade pronta |
| L24 | §9, §4, RF07 | Rota de notificações ausente em §8 | `GET /api/notificacoes`, `PATCH /api/notificacoes/:id/lida` no E6 | Só via `minhas-pendencias` | A — índice `notificacao(usuario_id, lida)` sugere leitura |
| L25 | §8 | Conteúdo de "minhas pendências" por perfil | USU: aguardando usuário; N1/N2: atribuídos ativos; GES/COO: aguardando aprovação | Aguardar a especificação | A como proposta |
| L26 | §5.7, §5.9 | "72 h" e "3 dias úteis" | 72 h corridas; 3 dias úteis = 33 h úteis (3 × 11 h) | 72 h úteis; 3 dias úteis de calendário | A — §5.9 contrasta os dois de propósito |
| L27 | §8, §4, §10 | Rotas não listadas: voto em artigo, CSV do painel | `POST /api/artigos/:id/votos`; `GET /api/painel/sla?formato=csv` | Rotas separadas por recurso | A |
| L28 | §6, §10 | Escopo do painel para GES, N1, N2 | GES filtrado pelo seu setor (§5.10); demais todos | Todos veem tudo | A |
| L29 | §0, §2, §12 | `schema.sql` x `migrations/` | `schema.sql` é a base até o E2; dali em diante, `db/migrations/NNNN_*.sql`; `db:reset` aplica tudo + seed | Só migrações desde o início | A — mais simples para a turma |
| L30 | §3, §5.7 | Valores de status com acento | Códigos sem acento em CHECK (`AGUARDANDO_APROVACAO`), rótulo na tela | Texto com acento | A — coerente com §3 |
| L31 | §1 | Stack: Express/Fastify; Knex/Prisma/Drizzle; React/HTML | Express + Knex + React/Vite | Fastify + Drizzle + React/Vite | A — SQL próprio, `FOR UPDATE` e `versao` explícitos |
| L32 | §8, §5.10 | Chamado fora do escopo: 403 ou 404 | 404 | 403 | A — não revela existência (RNF08) |
| L33 | §5.6, §3 | Ano do número do chamado | Ano da abertura em `America/Sao_Paulo` | Ano em UTC | A — evita CH errado no réveillon |
| L34 | §8 | "Transferir ativo": significado e histórico | Muda responsável/setor e registra em `log_auditoria` | Tabela própria de histórico do ativo | A — auditoria já cobre |
| L35 | §6, §8 | Avaliação: quem avalia e faixa da nota | Só o solicitante; faixa da especificação (proposta 1–5) | Qualquer GES do setor | A |
| L36 | §5.7 | Para onde vai o chamado Reaberto | Fila do nível do último atendente, com notificação a ele | Sempre fila N1 | A |

---

## 5. Riscos e ordem dos pontos sensíveis

Ordem global: **11.4 → 6 → 5.10 → 5.3 → 5.7 → 5.6**. Cada item só entra no encontro em que é usado.

1. **Relógio injetável (§11.4) — E3-T02.** Primeiro, porque bloqueio de login e token já dependem de tempo. Interface `Relogio { agora(): Date }`; serviços recebem por parâmetro/injeção. Testes: relógio fixo devolve sempre o mesmo instante; avançável soma minutos. Guarda: revisão rejeita `new Date()`/`Date.now()` em `services/` e `lib/` (exceto `RelogioSistema`).
2. **Permissões em `policies/` (§6) — E3-T04, ampliada em E4–E7.** Mapa ação → perfis; middleware `autorizar('acao')` na rota. Escopo de dados é outra verificação (no repositório). Testes: tabela esperada escrita à mão; para cada rota × 6 perfis + anônimo, verificar 2xx/401/403. Caso cruzado: GES com permissão de aprovar, mas chamado de outro setor → 404.
3. **Visibilidade no repositório (§5.10) — E5-T06, E6-T07, E7-T05.** O repositório exige o usuário logado como parâmetro obrigatório; não existe função "listar sem escopo" exposta a serviços de tela. Ordem: chamados (E5) → mensagens internas (E6) → artigos internos (E7). Testes: USU A não vê chamado de USU B em lista nem detalhe (404); GES vê seu setor/filial e não o outro; N1/N2/COO veem todos; nota interna ausente para USU/GES em detalhe, lista de mensagens e qualquer outra rota; artigo interno ausente em lista, detalhe e sugestões.
4. **Horas úteis (§5.3) — E5-T01 primeiro, antes de qualquer serviço de chamado (TDD); E6-T01 acrescenta o inverso.** Função pura, entrada/saída em UTC, cálculo no fuso `America/Sao_Paulo`, laço dia a dia. Casos de teste (horário de Brasília):
   - sexta 17:00 + 1 h → sexta 18:00; + 2 h → segunda 08:00 (§5.3)
   - segunda 06:00 + 1 h → segunda 08:00 (§5.3)
   - terça 18:30 + 1 h → quarta 08:00 (início após o expediente)
   - sábado 10:00 + 0,5 h → segunda 07:30 (Crítica, início no fim de semana)
   - segunda 07:00 + 11 h → segunda 18:00 (termina exatamente no fim do dia, não pula para o dia seguinte)
   - quarta 10:00 + 24 h → sexta 12:00 (virada de dias)
   - segunda 07:00 + 72 h → terça da semana seguinte 13:00 (atravessa fim de semana)
   - 0 segundos → o próprio instante
   - E6 "pausa no meio": Alta aberto segunda 07:00 (solução segunda 15:00), pausa segunda 10:00, retomada terça 09:00 → novo prazo terça 14:00
   - Propriedade: `somarSegundosUteis(a, segundosUteisEntre(a, b)) = b` para `b` dentro do expediente.
5. **Máquina de estados (§5.7) — E5-T05, ampliada em E6-T02 e E7-T01.** Tabela de dados `{de, acao, para, perfis, camposObrigatorios, efeitos}`; função pura `validarTransicao(status, acao, perfil, dados)` → ok | 422 | 403. Efeitos (primeira resposta, pausa, `data_resolucao`) no serviço. Cada encontro adiciona só as suas linhas. Testes: cada transição permitida; ≥1 proibida por estado; estados finais não saem; campo obrigatório ausente → 422; histórico e notificação gravados em toda transição (integração).
6. **Concorrência e versão (§5.6) — E5-T04 (sequência), E6-T03 (versão), E7-T01 (resolver).** Número: transação com `SELECT ... FOR UPDATE` em `sequencia_chamado` (cria a linha do ano com `INSERT ... ON CONFLICT DO NOTHING` antes). Versão: `UPDATE ... SET versao = versao + 1 WHERE id_chamado = $1 AND versao = $2`; 0 linhas → 409 com a mensagem de §5.6. Testes com Postgres real: 20 aberturas em paralelo → 20 números distintos e sequenciais; dois `assumir` com a mesma versão em `Promise.all` → um 200, um 409; o mesmo para escalar, redistribuir e resolver.

Riscos gerais:

| Risco | Efeito | Mitigação |
|---|---|---|
| Especificação ausente (L01–L03) | Critérios e testes de E3/E4 incertos | Cobrar no E1; testes derivados como provisórios |
| Fuso/horário em horas úteis | Prazos errados em todo o sistema | TDD com os casos acima; biblioteca de fuso (ex.: Luxon) em vez de aritmética manual |
| Regra vazando para rota/tela | Permissão contornável | Revisão por camada; testes de integração pela API |
| Testes de tempo instáveis | Falsos negativos | Só relógio injetado; jobs chamados direto |
| E7 sobrecarregado | Atraso no fim | Dividir em duas frentes; painel por consulta simples primeiro |

---

## 6. Checklist de cobertura

Cada item tem ao menos uma tarefa e um teste.

| Item | Tarefa | Teste | OK |
|---|---|---|---|
| RN01 | E2-T03, E5-T02 | unit prioridade (12 células) | sim |
| RN02 | E4-T04, E5-T03 | unit sla; integ parametros-sla | sim |
| RN03 | E5-T01, E6-T01, E6-T02, E6-T04, E7-T01 | unit datas-uteis; e2e C3 | sim |
| RN04 | E6-T09 | integ job-alertas | sim (encontro: L22) |
| RN05 | E5-T08 | integ alterar-prioridade | sim (L16) |
| RN07 / RN11 | E5-T06, E6-T07, E7-T05 | integ escopo-* | sim |
| RN08 | E7-T04 | integ job-fechamento; e2e C6 | sim |
| RN09 | E7-T02 | unit reabertura; integ reabrir | sim |
| RF07 | E5-T07, E6-T08 | integ notificacao | sim |
| RF16 | E7-T04 | integ job-fechamento | sim |
| RF18 / T10 | E7-T06, E7-T07 | integ painel, painel-csv | sim |
| RNF01 | E3-T06 | integ auth | sim |
| RNF06 | E2-T02, E3-T09/T10, E4-T02/T03 | integ exclusao-logica | sim |
| RNF08 | E3-T11 | integ lgpd-serializacao | sim |
| RNF09 | E6-T07 | integ anexos | sim (encontro: L23) |
| T01 | E2-T02, E3-T07 | integ recuperacao | sim |
| §5.6, §5.7, §5.10, §6, §11.4, §5.3 | ver seção 5 | ver seção 5 | sim |
| C1, C2 | E5-T10 | e2e criterio-1/2 | tarefa e teste previstos; conteúdo pendente (L02) |
| C3 | E6-T12 | e2e criterio-3 | sim (parcial pelo §5.4; confirmar L02) |
| C4, C5 | E6-T12 | e2e criterio-4/5 | conteúdo pendente (L02) |
| C6 | E7-T09 | e2e criterio-6 | sim (§11.3) |
| C7, C8 | E7-T09 | e2e criterio-7/8 | conteúdo pendente (L02) |
| Testes 1–10 E3 / 1–11 E4 | E3, E4 | derivados | pendente (L03) |

Corrigido durante a verificação: RN04, RNF09 e a rota de notificações não tinham encontro definido no documento — alocados em E6 e registrados como L22, L23 e L24. Fechamento e resolução automáticos ficaram juntos no E7 (§5.9), embora "Aguardando usuário" nasça no E6, porque o destino (Resolvido) só existe no E7.

**Sem cobertura verificável (dependem da especificação):** conteúdo de C1, C2, C4, C5, C7, C8; testes 1–10 do E3 e 1–11 do E4; RN06, RN10 e demais RF/RNF/T não citados no documento técnico.

---

## Verificação deste plano

- Após aprovação: criar `docs/` e salvar este conteúdo em `docs/PLANO.md` (única escrita autorizada no momento).
- Em cada encontro: `db:reset` 2×, `vitest run` (unit + integração) e `playwright test` dos critérios do encontro; atualizar `docs/rastreabilidade.csv` (teste e status) e `PREMISSAS.md`.
