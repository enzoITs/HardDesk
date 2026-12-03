# PREMISSAS

Cada decisão adotada, com origem e status. Status: adotada, a validar, resolvida pelo docente.
Recomendação A de cada linha é a proposta adotada até o docente responder. Detalhes em `docs/PLANO.md` seção 4.

| ID | Origem | Questão | Alternativa A (proposta) | Alternativa B | Recomendação | Status |
|---|---|---|---|---|---|---|
| L01 | §0 | Especificação de requisitos ausente (seção 9 de colunas, RF/RNF/T completos, telas) | Obter antes do E2 | Seguir só o doc técnico | A - bloqueia schema e critérios | a validar |
| L02 | §11.3, §12 | Texto dos critérios C1-C8 | Copiar da especificação | Redigir proposta pelo escopo do encontro | A; B se o docente não fornecer | a validar |
| L03 | §12 | Testes 1-10 (E3) e 1-11 (E4) | Copiar da especificação | Usar testes derivados do plano | A; B provisória | a validar |
| L04 | §5.7, §6 | Aprovadores de serviço | GES e COO aprovam e reprovam | Só GES aprova | A | adotada, aguarda validação |
| L05 | §5.1 | Matriz impacto x urgência é proposta | Adotar proposta no seed | Fixar só filial+Alta=Crítica | A - tabela editável sem código | adotada, aguarda validação |
| L06 | §3.1, §8 | Quem edita a matriz de prioridade | Só seed/migração | Rota PUT /api/matriz-prioridade | A | adotada, aguarda validação |
| L07 | §5.3, §13 | Feriados entram no SLA | Opcional; lista vazia | Obrigatório no E5 | A | adotada, aguarda validação |
| L08 | §7 | Sessão: duração e armazenamento | 8 h / 30 d, sessão em tabela Postgres | Sessão em memória | A | adotada, aguarda validação |
| L09 | §4 | Subcategoria única | Por categoria | Na base inteira | A | adotada, aguarda validação |
| L10 | §4 | Solução > resposta | Estritamente maior | Maior ou igual | A | adotada, aguarda validação |
| L11 | §15.6 | Ordem entre prioridades nos SLAs | Crítica<=Alta<=Média<=Baixa | Sem ordem | A | adotada, aguarda validação |
| L12 | §3.1 | Campos não listados na especificação | Adotar todos de §3.1 | Só os usados por encontro | A | adotada, aguarda validação |
| L13 | §5.8 | 3ª reabertura | Novo chamado vinculado | Bloquear 422 | A | adotada, aguarda validação |
| L14 | §5.2, §5.7 | Início do SLA com aprovação | Na aprovação | Na abertura | A | adotada, aguarda validação |
| L15 | §5.7 | Campo de serviço com aprovação | servico_catalogo.exige_aprovacao | Regra por categoria | A | adotada, aguarda validação |
| L16 | §5.1 | Alteração de prioridade (RN05) | Ação alterar_prioridade em /transicoes, N1/N2/COO, recalcula prazos | Rota própria | A | adotada, aguarda validação |
| L17 | §5.10 | Escopo de ADM sobre chamados | Só os próprios | Todos | A - menor privilégio | adotada, aguarda validação |
| L18 | §5.10 | Modelo de filial/setor do chamado | Gravar setor_id e filial no chamado | Derivar do solicitante | A | adotada, aguarda validação |
| L19 | §5.7 x §6 | Conflitos de perfil (escalar, assumir, cancelar) | Interseção de §6 e §5.7 | Só §6 | A | adotada, aguarda validação |
| L20 | §8 x §5.7 | /pausar e /retomar x transições | Delegam ao serviço de transição | Só /transicoes | A | adotada, aguarda validação |
| L21 | §5.4 | Recálculo após pausa | Horas úteis restantes a partir da retomada | Prazo + segundos corridos | A | adotada, aguarda validação |
| L22 | §5.5 | Alertas: encontro, base 80%, prazo, coordenador | E6; 80% em horas úteis do prazo vigente; todos os COO | Só solução | A | adotada, aguarda validação |
| L23 | §7 | Anexos: encontro e rota | E6, GET /api/anexos/:id | E5 na abertura | A | adotada, aguarda validação |
| L24 | §9, RF07 | Rota de notificações | GET /api/notificacoes e PATCH .../lida no E6 | Só minhas-pendencias | A | adotada, aguarda validação |
| L25 | §8 | Conteúdo de minhas pendências | USU aguardando usuário; N1/N2 atribuídos; GES/COO aprovações | Aguardar especificação | A | adotada, aguarda validação |
| L26 | §5.7, §5.9 | 72 h e 3 dias úteis | 72 h corridas; 3 dias úteis = 33 h úteis | 72 h úteis | A | adotada, aguarda validação |
| L27 | §8, §10 | Rotas de voto e CSV | POST /api/artigos/:id/votos; ?formato=csv | Rotas separadas | A | adotada, aguarda validação |
| L28 | §6, §10 | Escopo do painel | GES filtrado por setor; demais todos | Todos veem tudo | A | adotada, aguarda validação |
| L29 | §0, §2 | schema.sql x migrations | schema.sql até E2; depois db/migrations | Só migrações | A | adotada, aguarda validação |
| L30 | §3, §5.7 | Status com acento | Códigos sem acento, rótulo na tela | Texto com acento | A | adotada, aguarda validação |
| L31 | §1 | Stack | Express + Knex + React/Vite (decidido pela equipe) | Fastify + Drizzle | A - adotada | adotada (decisão da equipe) |
| L32 | §8, §5.10 | Fora do escopo: 403 ou 404 | 404 | 403 | A | adotada, aguarda validação |
| L33 | §5.6 | Ano do número do chamado | Ano em America/Sao_Paulo | UTC | A | adotada, aguarda validação |
| L34 | §8 | Transferir ativo | Muda responsável/setor + log_auditoria | Tabela própria | A | adotada, aguarda validação |
| L35 | §6, §8 | Quem avalia e faixa da nota | Solicitante; 1-5 | GES do setor | A | adotada, aguarda validação |
| L36 | §5.7 | Destino do chamado Reaberto | Fila do nível do último atendente | Sempre N1 | A | adotada, aguarda validação |
| L37 | §5.8, §5.3 | Reabertura e SLA | O tempo em Resolvido não conta: prazo de solução deslocado como numa pausa (pausa sintética `REABERTURA`) | Reiniciar o SLA do zero | A | adotada, aguarda validação |
| L38 | §5.7 | Quantidade de status | O fluxo tem 11 status (incluindo Reprovado e Reaberto); a tabela de §5.7 lista 15 transições | Manter "10 status" do texto | A | adotada, aguarda validação |
| L39 | §11.3, §12 | Texto dos critérios C1-C8 (desdobra L02) | Propostos pelo escopo de cada encontro: C1 abertura com número, prioridade e prazos; C2 aprovação do gestor e início do SLA; C3 pausa e retomada recalculam o prazo; C4 atendimento em dois níveis; C5 mensagens, nota interna e anexos; C6 fechamento automático em 72 h; C7 avaliação e reabertura; C8 base de conhecimento e painel com CSV | Texto da especificação | A até o docente fornecer o texto | adotada, aguarda validação |
| L40 | §5.8, RN08, RN09 | Janela de reabertura x fechamento automático | Reabrir só a partir de Resolvido; como o job fecha em 72 h, na prática a janela útil é de 72 h. Os 5 dias seguem como regra da função `decidirReabertura` (testada em unidade) | Permitir reabrir Fechado por até 5 dias | A - segue a tabela de transições de §5.7 | adotada, aguarda validação |
| L41 | §11.3 | Ambiente dos testes ponta a ponta | Variáveis `RELOGIO_ARQUIVO`, `MAIL_ARQUIVO`, `JOBS_INTERVALO_MS` e `RATE_LIMIT_MAX`, usadas só pelo Playwright, para viajar no tempo, ler e-mails simulados e acelerar os jobs; sem rota de teste | Endpoint de teste para mudar o relógio | A - nenhuma superfície nova na API | adotada |
