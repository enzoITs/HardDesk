# HDTI - Help Desk de TI com Controle de SLA
## Documento técnico e informações adicionais

Este documento complementa a especificação de requisitos (Projeto 5 de 8). Ele reúne apenas a parte técnica: stack, arquitetura, modelo, regras implementáveis, API, segurança, testes e convenções. Use-o como contexto de trabalho do Claude Code.

Sempre que houver conflito entre este documento e a especificação, a especificação vale. Dúvidas ficam em `PREMISSAS.md`.

---

## 0. Como o Claude Code deve trabalhar neste projeto

- Leia `docs/` e `PREMISSAS.md` antes de qualquer alteração.
- Faça uma tarefa por vez, com commit por funcionalidade. A mensagem cita o requisito: `RN01: cálculo de prioridade`.
- Não implemente o que pertence a outro encontro. A ordem está na seção 12.
- Regra de negócio fica no serviço, nunca na rota nem no componente de tela.
- Toda permissão é verificada no servidor. Esconder botão não conta.
- Se encontrar lacuna no documento, não invente regra. Registre em `PREMISSAS.md` com a seção de origem e a proposta, marcada como "a validar".
- Não use dados reais. Use apenas o seed de teste.
- Antes de encerrar uma tarefa, rode os testes e confirme que a migração roda do zero.

---

## 1. Stack e decisões técnicas

| Camada | Escolha | Motivo |
|---|---|---|
| Linguagem | TypeScript (Node.js 20 LTS) | Tipagem ajuda a manter contratos entre front e back |
| Servidor | Express ou Fastify | Simples e amplamente conhecido pela turma |
| Banco | PostgreSQL 15+ | Relacional, exigido pelo modelo de dados e por `pgcrypto`/`unaccent` |
| Acesso a dados | Query builder (Knex) ou ORM leve (Prisma/Drizzle) | Controle das consultas e das constraints |
| Migrações | Ferramenta do ORM ou arquivos SQL numerados | Reprodutível do zero |
| Senhas | bcrypt, custo 12 | RNF01 |
| Testes | Vitest (unidade e integração) e Playwright (fluxo ponta a ponta) | Rápidos e com boa integração ao TypeScript |
| Front-end | React + Vite, ou HTML com TypeScript para o escopo mínimo | Responsivo e componentizado |
| E-mail (desenvolvimento) | Mailpit ou log no console | Recuperação de senha sem serviço externo |

Se o docente definir outro stack, a equipe troca esta tabela e registra a decisão no README.

### Variáveis de ambiente (`.env.example`)

```
DATABASE_URL=postgres://hdti:hdti@localhost:5432/hdti
SESSION_SECRET=troque-em-producao
APP_BASE_URL=http://localhost:3000
TZ_NEGOCIO=America/Sao_Paulo
UPLOAD_DIR=./storage/uploads
UPLOAD_MAX_BYTES=5242880
MAIL_MODE=console        # console | smtp
SMTP_HOST=localhost
SMTP_PORT=1025
LOGIN_MAX_TENTATIVAS=5
LOGIN_BLOQUEIO_MINUTOS=15
RECUPERACAO_VALIDADE_MINUTOS=60
```

---

## 2. Estrutura de pastas sugerida

```
hdti/
├── db/
│   ├── schema.sql
│   ├── seed.sql
│   └── migrations/
├── src/
│   ├── server/
│   │   ├── routes/          # só recebe a requisição e chama o serviço
│   │   ├── services/        # regras de negócio (prioridade, SLA, transições)
│   │   ├── repositories/    # acesso ao banco, sem regra
│   │   ├── policies/        # matriz de permissões por perfil
│   │   ├── validators/      # validação de entrada
│   │   ├── middleware/      # autenticação, autorização, erros
│   │   └── lib/            # clock, email, storage, datas úteis
│   └── web/                 # telas
├── tests/
│   ├── unit/                # matriz de prioridade, SLA, transições
│   ├── integration/         # permissões por perfil, API
│   └── e2e/                 # roteiro de aceite
├── prototipo/
├── docs/
│   ├── der.md
│   └── rastreabilidade.csv
├── PREMISSAS.md
├── README.md
└── .env.example
```

Regra de camada: `routes → services → repositories → banco`. Nenhuma rota fala com o banco diretamente.

---

## 3. Convenções de dados

- Nomes de tabelas e colunas em snake_case, sem acentos, conforme a seção 9 da especificação.
- Chave primária `id_<entidade>`, chave estrangeira `<entidade>_id`.
- Datas e horas são gravadas em UTC (`TIMESTAMPTZ`). A exibição converte para `America/Sao_Paulo`.
- Dinheiro: `NUMERIC(12,2)`. Nunca use `FLOAT` para valores ou horas de SLA.
- Exclusão lógica em todas as tabelas de negócio (RNF06). Nunca use `DELETE` em `chamado`, `chamado_historico`, `log_auditoria` ou `usuario`.
- Toda tabela com estado tem coluna `versao INTEGER NOT NULL DEFAULT 1`, usada em controle otimista (seção 5.6).

### 3.1 Campos que a especificação não lista e precisam existir

Estes campos são necessários para cumprir as regras. Adicione-os e registre no DER e em `PREMISSAS.md`.

| Tabela | Campo | Motivo |
|---|---|---|
| `chamado` | `versao` | Controle otimista ao assumir ou transferir |
| `chamado` | `chamado_origem_id` (FK, nullable) | Chamado novo aberto quando a reabertura excede 2 vezes (RN09) |
| `chamado` | `alerta_80_enviado`, `alerta_vencido_enviado` (booleanos) | Evitar alerta duplicado (RN04) |
| `chamado` | `ultima_atualizacao_status` (timestamp) | Ordenação e auditoria |
| `chamado_pausa` | `segundos_pausados` (inteiro, calculado ao retomar) | Recalcular o prazo sem reprocessar histórico |
| `usuario` | `versao` | Controle otimista em redefinição de senha |
| `token_recuperacao` | nova tabela: `id`, `usuario_id`, `hash_token`, `expira_em`, `usado_em` | Link de recuperação de uso único (T01) |
| `sequencia_chamado` | nova tabela: `ano INT PK`, `ultimo_numero INT` | Número CH-AAAA-NNNNNN sem colisão |
| `matriz_prioridade` | nova tabela: `impacto`, `urgencia`, `prioridade` | Tabela editável de RN01 |
| `feriado` | nova tabela (desafio opcional): `data`, `descricao` | Cálculo de SLA com feriados |

---

## 4. Modelo de dados: pontos de atenção

- `usuario.perfil_acesso` é um único valor (seção 3: cada usuário tem exatamente um perfil). Use `CHECK` com os seis valores: `ADM`, `USU`, `N1`, `N2`, `COO`, `GES`.
- `usuario.matricula`: `UNIQUE`, somente dígitos, até 10 caracteres.
- `usuario.email`: `UNIQUE` sem diferença de maiúsculas. Crie índice em `lower(email)`.
- `setor.sigla_setor`: `UNIQUE` com maiúsculas. Use `CHECK (sigla_setor = upper(sigla_setor))`.
- `ativo_ti.numero_patrimonio` e `ativo_ti.numero_serie`: `UNIQUE`.
- `ativo_ti.data_fim_garantia > data_aquisicao` com `CHECK`.
- `servico_catalogo`: `UNIQUE (categoria, subcategoria)` (premissa 2 do encontro 4).
- `servico_catalogo`: se `sla_proprio = true`, então os dois SLAs são obrigatórios; `sla_solucao_horas > sla_resposta_horas`. Use `CHECK` com `CASE`.
- `chamado.numero_chamado`: `UNIQUE`.
- `chamado_historico`: somente `INSERT`. Use um trigger ou permissão de banco que bloqueie `UPDATE` e `DELETE`.
- `artigo_conhecimento.votos_util_sim` e `votos_util_nao`: contadores, atualizados em transação.

Índices mínimos recomendados:

```
chamado(status_chamado, prazo_resposta)
chamado(status_chamado, prazo_solucao)
chamado(solicitante_id)
chamado(atendente_id, status_chamado)
chamado(filial, data_abertura)
chamado_historico(chamado_id, data_hora)
notificacao(usuario_id, lida)
log_auditoria(tabela_afetada, registro_id)
```

---

## 5. Regras de negócio implementáveis

### 5.1 Matriz de prioridade (RN01)

A especificação fixa apenas um caso: "Toda a filial" + "Alta" = Crítica. A tabela abaixo é uma **proposta** para ser validada com o docente e guardada em `matriz_prioridade`.

| Impacto \ Urgência | Baixa | Média | Alta |
|---|---|---|---|
| Só eu (usuário) | Baixa | Baixa | Média |
| Meu setor | Baixa | Média | Alta |
| Toda a filial | Média | Alta | **Crítica** |
| Toda a empresa | Alta | Crítica | Crítica |

A prioridade é calculada no momento da abertura e pode ser alterada depois, com justificativa obrigatória (RN05). A alteração grava em `chamado_historico` e em `log_auditoria`.

### 5.2 Prazos de SLA (RN02)

| Prioridade | Resposta | Solução |
|---|---|---|
| Crítica | 0,5 h | 4 h |
| Alta | 1 h | 8 h |
| Média | 4 h | 24 h |
| Baixa | 8 h | 72 h |

Se o serviço tem `sla_proprio = true`, ele usa os seus próprios valores. Caso contrário, usa `parametro_sla`.

### 5.3 Cálculo de prazo em horas úteis

Este é o ponto mais sensível do projeto. Implemente como função pura, em `lib/datas-uteis.ts`, que recebe o instante inicial, a quantidade de segundos úteis e o calendário, e devolve o instante final.

Regras:
- Horas úteis: segunda a sexta, das 07:00 às 18:00 (`America/Sao_Paulo`). Isso dá 11 h por dia.
- Fim de semana não conta.
- Feriados não contam quando a tabela `feriado` existir (desafio opcional).
- Pausas não contam (RN03).

Algoritmo sugerido: percorra dia a dia a partir do instante inicial, somando os segundos úteis de cada dia até atingir o total. Não use aritmética de dias corridos.

Exemplo de verificação (use nos testes):
- Abertura sexta 17:00, prazo de resposta de 1 h (Alta). Só existe 1 h útil antes das 18:00 de sexta, então o prazo vence sexta 18:00. Se o prazo fosse de 2 h, o restante cairia na segunda: 07:00 + 1 h = segunda 08:00.
- Abertura segunda 06:00. O relógio começa às 07:00. Com prazo de 1 h, o vencimento é segunda 08:00.

### 5.4 Respostas e solução (RN03)

- `data_primeira_resposta` é gravada na primeira vez que o chamado sai de `Novo` para `Em atendimento`. Esse é o marco do SLA de resposta.
- `data_resolucao` é gravada na transição para `Resolvido`. Esse é o marco do SLA de solução.
- Cada pausa grava `inicio_pausa` e `fim_pausa`. Ao retomar, `segundos_pausados` é somado e o `prazo_solucao` é recalculado a partir do instante da retomada (critério 3 do aceite).

### 5.5 Alertas (RN04)

- Um job roda a cada 5 minutos e marca alertas:
  - 80% do prazo consumido: alerta ao atendente responsável (`alerta_80_enviado`).
  - Prazo vencido: alerta ao coordenador (`alerta_vencido_enviado`).
- O job é idempotente. Os dois campos booleanos evitam repetição.
- Em testes, o job é chamado diretamente, não por temporizador.

### 5.6 Concorrência

- Assumir, transferir, escalar e resolver usam `UPDATE ... WHERE id_chamado = $1 AND versao = $2`. Se nenhuma linha for afetada, responda 409 com mensagem "o chamado foi alterado por outra pessoa, atualize a tela".
- Número do chamado: transação com `SELECT ... FOR UPDATE` em `sequencia_chamado`.

### 5.7 Máquina de estados

| De | Para | Quem | Condição |
|---|---|---|---|
| Aguardando aprovação | Novo | Gestor | Aprovado |
| Aguardando aprovação | Reprovado | Gestor / TI | Motivo obrigatório |
| Novo | Em atendimento | N1 / N2 | Registra primeira resposta |
| Novo | Cancelado | Usuário / TI | Motivo obrigatório |
| Em atendimento | Aguardando usuário | N1 / N2 | Pergunta feita; pausa do SLA |
| Em atendimento | Aguardando terceiro | N1 / N2 | Protocolo obrigatório; pausa do SLA |
| Em atendimento | Escalado N2 | N1 | Motivo e testes realizados obrigatórios |
| Em atendimento | Resolvido | N1 / N2 | Solução, causa e tempo gasto obrigatórios |
| Escalado N2 | Em atendimento | N2 | Assume |
| Aguardando usuário | Em atendimento | N1 / N2 / usuário | Retomada |
| Aguardando usuário | Resolvido | Sistema | Sem resposta em 3 dias úteis |
| Aguardando terceiro | Em atendimento | N1 / N2 | Retomada |
| Resolvido | Fechado | Usuário / Sistema | Avaliação ou 72 h sem resposta |
| Resolvido | Reaberto | Usuário | Até 5 dias corridos, no máximo 2 vezes |
| Reaberto | Em atendimento | N1 / N2 | Assume |

Estados finais: `Fechado`, `Cancelado`, `Reprovado`. Qualquer transição não listada retorna 422.

Toda transição grava em `chamado_historico` (data/hora, usuário, status anterior, status novo, comentário) e cria `notificacao` para o próximo responsável.

Premissa a registrar: o status "Aguardando aprovação" tem como próximo passo o gestor, mas a matriz de permissões (seção 4) também dá aprovação ao Coordenador. A equipe deve adotar Gestor e Coordenador como aprovadores e validar com o docente.

### 5.8 Reabertura (RN09)

- A reabertura é permitida até 5 dias corridos após a resolução (`data_resolucao + 5 dias`).
- No máximo 2 reaberturas por chamado (`qtd_reaberturas < 2`).
- Na terceira tentativa, o sistema cria um novo chamado com `chamado_origem_id` apontando para o original e encerra o original como Fechado.

### 5.9 Fechamento automático (RN08, RF16)

- Chamado em `Resolvido` sem avaliação em 72 h vira `Fechado` com `fechado_automaticamente = true`.
- Chamado em `Aguardando usuário` sem resposta em 3 dias úteis vira `Resolvido` automaticamente.
- Esses dois prazos são independentes. Não os misture.

### 5.10 Visibilidade (RN07, RN11)

Aplique no repositório, como filtro obrigatório, não na tela:
- `USU`: `solicitante_id = usuario logado`.
- `GES`: `filial e setor do chamado = setor do gestor`.
- `N1`, `N2`, `COO`: todos os chamados. Mensagens com `tipo_mensagem = 'interna'` são excluídas para `USU` e `GES`, em toda consulta, incluindo API.
- Artigo `visibilidade = 'interno'` não aparece para `USU` e `GES`.

---

## 6. Permissões

Implemente como uma tabela de políticas em `policies/`, não como `if` espalhado. Exemplo de mapa:

```ts
export const permissoes = {
  'catalogo.editar':        ['ADM', 'COO'],
  'catalogo.consultar':     ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'],
  'inventario.editar':      ['ADM', 'N1', 'N2', 'COO'],
  'parametro_sla.editar':   ['ADM', 'COO'],
  'chamado.abrir':          ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'],
  'chamado.assumir':        ['N1', 'N2', 'COO'],
  'chamado.escalar':        ['N1', 'N2'],
  'chamado.redistribuir':   ['N2', 'COO'],
  'chamado.aprovar_servico':['GES', 'COO'],
  'chamado.avaliar':        ['USU', 'GES'],
  'artigo.criar':           ['N1', 'N2'],
  'artigo.aprovar':         ['COO'],
  'painel.consultar':       ['ADM', 'COO', 'N1', 'N2', 'GES'],
  'usuario.gerenciar':      ['ADM'],
  'setor.gerenciar':        ['ADM'],
};
```

Os filtros de escopo (seção 5.10) são aplicados sobre essa lista. Permissão de perfil e escopo de dados são verificações separadas.

---

## 7. Segurança

- Senhas: bcrypt com custo 12. Nunca grave, logue ou retorne senha ou hash.
- Login: contador `tentativas_login`. Ao atingir 5, grave `bloqueado_ate = agora + 15 min`. Mensagem genérica, sem revelar se o e-mail existe.
- Token de recuperação: gere 32 bytes aleatórios, guarde apenas o SHA-256, valide 1 hora, marque `usado_em` no primeiro uso.
- Sessão: cookie `HttpOnly`, `Secure` em produção, `SameSite=Lax`. Expiração padrão de 8 h. "Manter conectado" (padrão desmarcado) estende para 30 dias. Registre a escolha em `PREMISSAS.md`.
- CSRF: use token em todos os formulários e requisições que mudam estado.
- Entrada: valide no servidor com o tamanho e o tipo da seção 9. Escape toda saída HTML.
- Upload:
  - limite de 5 MB por arquivo (RNF09);
  - aceite apenas PDF, JPG e PNG, validados pelos primeiros bytes (magic bytes), não pela extensão;
  - grave com nome aleatório, fora da pasta pública;
  - sirva apenas por rota autorizada, com a mesma regra de visibilidade do chamado.
- LGPD (RNF08): não exponha e-mail, telefone ou matrícula além do necessário para o perfil. Logs não contêm dados pessoais completos.
- Rate limit: recomendado no login e na recuperação, além do bloqueio por conta.

---

## 8. API (esboço)

Convenções:
- Prefixo `/api`. JSON em entrada e saída.
- Listagem: `?pagina=1&tamanho=20&busca=...&filtro_...`. Resposta com `{ itens, total, pagina, tamanho }`.
- Datas na API em ISO 8601 UTC. A tela formata para dd/mm/aaaa e hh:mm.
- Erros no formato:

```json
{ "erro": { "codigo": "VALIDACAO", "mensagem": "Corrija os campos destacados", "campos": { "sigla_setor": "Sigla já cadastrada" } } }
```

Códigos HTTP: 400 entrada inválida, 401 não autenticado, 403 sem permissão, 404 não encontrado, 409 conflito de versão ou duplicidade, 422 regra de negócio.

Recursos principais (encontro em que entram):

| Recurso | Rotas | Encontro |
|---|---|---|
| Auth | `POST /api/login`, `POST /api/logout`, `POST /api/recuperacao`, `POST /api/recuperacao/:token`, `POST /api/trocar-senha` | 3 |
| Setores | `GET/POST /api/setores`, `PUT /api/setores/:id`, `PATCH /api/setores/:id/status` | 3 |
| Usuários | `GET/POST /api/usuarios`, `PUT /api/usuarios/:id`, `PATCH /api/usuarios/:id/status`, `POST /api/usuarios/:id/redefinir-senha` | 3 |
| Serviços | `GET/POST /api/servicos`, `PUT /api/servicos/:id`, `PATCH /api/servicos/:id/status` | 4 |
| Ativos | `GET/POST /api/ativos`, `PUT /api/ativos/:id`, `POST /api/ativos/:id/transferir` | 4 |
| Parâmetros | `GET /api/parametros-sla`, `PUT /api/parametros-sla` | 4 |
| Chamados | `GET/POST /api/chamados`, `GET /api/chamados/:id`, `POST /api/chamados/:id/transicoes` | 5 |
| Mensagens | `GET/POST /api/chamados/:id/mensagens` | 6 |
| Pausas | `POST /api/chamados/:id/pausar`, `POST /api/chamados/:id/retomar` | 6 |
| Filas | `GET /api/filas/n1`, `GET /api/filas/n2` | 6 |
| Pendências | `GET /api/minhas-pendencias` | 6 |
| Avaliação | `POST /api/chamados/:id/avaliacao`, `POST /api/chamados/:id/reabrir` | 7 |
| Artigos | `GET/POST /api/artigos`, `PUT /api/artigos/:id`, `POST /api/artigos/:id/aprovar` | 7 |
| Sugestão | `GET /api/artigos/sugestoes?titulo=...` | 7 |
| Painel | `GET /api/painel/sla?inicio&fim&filial&atendente` | 7 |

Transição de chamado: `POST /api/chamados/:id/transicoes` com `{ "acao": "assumir" | "escalar" | "resolver" | ..., "versao": 3, "comentario": "...", "dados": { ... } }`. Centralizar as transições em um único endpoint facilita a auditoria.

---

## 9. Notificações e e-mail

- Notificação no sistema (`notificacao`) é obrigatória (RF07). E-mail é opcional.
- `MAIL_MODE=console` escreve o conteúdo no log em desenvolvimento. Nunca envie e-mail real com dados de teste.
- Gatilhos: mudança de status (próximo responsável), alerta de SLA (RN04), recuperação de senha, senha provisória redefinida.

---

## 10. Painel de SLA (T10, RF18)

Métricas calculadas em consulta, não em tabela:
- percentual de SLA de resposta e de solução cumpridos;
- chamados vencidos, com responsável e atraso;
- volume por categoria, por técnico e por prioridade;
- satisfação média (`AVG(nota_atendimento)`);
- resolução no 1º nível: resolvidos sem escalonamento / total.

Use `GROUP BY` com os filtros de período, filial e técnico. Se a consulta ficar lenta, crie uma view materializada e atualize no job.

Exportação CSV: mesmo filtro da tela, com cabeçalho em português e separador `;`, codificação UTF-8 com BOM para abrir no Excel.

---

## 11. Testes

### 11.1 Unidade (sem banco)
- Matriz de prioridade: cada célula.
- Cálculo de horas úteis: virada de dia, fim de semana, início fora do expediente, pausa no meio.
- Máquina de estados: toda transição permitida e pelo menos uma proibida por estado.
- Reabertura: limite de 5 dias e de 2 vezes.
- Validações de entrada.

### 11.2 Integração (com PostgreSQL de teste)
- Permissões: matriz completa, perfil por perfil, pela API. Uma requisição de cada perfil para cada rota.
- Escopo: usuário não vê chamado de outro; gestor vê só o próprio setor; nenhum perfil externo vê nota interna.
- Concorrência: duas requisições de assumir o mesmo chamado, uma deve receber 409.
- Auditoria: toda alteração em cadastro gera `log_auditoria`.

### 11.3 Ponta a ponta (roteiro de aceite)
Os oito critérios da seção 12 da especificação viram testes Playwright, com dados do seed. Para o critério 6 (fechamento em 72 h), o teste altera a data de resolução diretamente no banco, como o documento permite.

### 11.4 Relógio controlado
Não use `new Date()` nas regras. Injete um objeto `Relogio` com `agora()`. Em teste, use um relógio fixo ou avançável. Esta é a base para todos os testes de prazo, pausa e fechamento.

---

## 12. Ordem de execução e critérios de pronto por encontro

| Encontro | Escopo técnico | Pronto quando |
|---|---|---|
| 1 | Fluxograma e divisão de tarefas | Fluxograma validado; premissas registradas |
| 2 | DER, `schema.sql`, `seed.sql`, protótipo | Schema e seed rodam do zero, duas vezes seguidas |
| 3 | Estrutura, auth, recuperação, perfis, setores, usuários, auditoria | Testes 1 a 10 do encontro 3 passam |
| 4 | Catálogo, inventário, parâmetros de SLA | Testes 1 a 11 do encontro 4 passam |
| 5 | Abertura de chamado, número, prioridade, prazos, aprovação, histórico | Critérios 1 e 2 do aceite passam |
| 6 | Filas, atendimento, mensagens, pausas, escalonamento, notificações, pendências | Critérios 3, 4 e 5 passam |
| 7 | Resolução, avaliação, fechamento, reabertura, base de conhecimento, painel | Critérios 6, 7 e 8 passam |
| 8 | Testes do ciclo completo, README, manual, apresentação | Roteiro completo passa com cada perfil |

---

## 13. Desafios opcionais (técnico)

- **Feriados no SLA:** tabela `feriado` e a função de horas úteis passa a consultá-la. Teste com um feriado no meio do prazo.
- **Abertura por e-mail:** leia um `.eml` enviado por upload, extraia remetente (para achar o usuário), assunto (título) e corpo (descrição). Use a mesma função de abertura do encontro 5. Não crie rota paralela de criação.

---

## 14. Entregáveis do repositório

- `README.md`: instalação, variáveis de ambiente, como criar o banco, como rodar testes, como o e-mail é simulado, perfis de teste e senha de teste.
- `PREMISSAS.md`: cada decisão adotada, com a seção de origem e o status ("adotada", "a validar", "resolvida pelo docente").
- `docs/der.md`: DER completo em Mermaid.
- `docs/rastreabilidade.csv`: requisito, tela, rota, teste, responsável, status.
- Histórico Git com commits de todos os integrantes.

---

## 15. Lista de premissas a levar ao docente

1. Matriz completa de impacto × urgência (proposta na seção 5.1).
2. Aprovadores de serviço: Gestor, Coordenador ou ambos (seção 5.7).
3. Feriados entram no SLA? Se sim, a tabela é obrigatória no encontro 5.
4. Subcategoria única por categoria ou na base inteira (premissa 2 do encontro 4).
5. SLA de solução estritamente maior que o de resposta (premissa 3 do encontro 4).
6. Ordem obrigatória entre prioridades nos SLAs (premissa 4 do encontro 4).
7. Duração da sessão e da opção "manter conectado" (seção 7).
8. Campos que a especificação não lista, mas as regras exigem (seção 3.1).
9. O que acontece com a reabertura na terceira tentativa: novo chamado vinculado (RN09) é o padrão adotado.

---

## 16. Glossário rápido

- **N1 / N2:** primeiro e segundo nível de atendimento.
- **SLA de resposta:** prazo até a primeira ação de atendimento (assumir).
- **SLA de solução:** prazo até a resolução.
- **Horas úteis:** segunda a sexta, 07:00 às 18:00, descontadas as pausas.
- **Pausa:** estado em que o relógio do SLA para (Aguardando usuário ou Aguardando terceiro).
- **Escopo:** filtro de dados por perfil e por setor ou filial, aplicado no repositório.
