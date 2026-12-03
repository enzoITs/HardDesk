# PREMISSAS

Cada decisão adotada, com origem e status. Status: adotada, a validar, resolvida pelo docente.
Recomendação A de cada linha é a proposta adotada até o docente responder. Detalhes em `docs/PLANO.md` seção 4.

| ID | Origem | Questão | Alternativa A (proposta) | Alternativa B | Recomendação | Status |
|---|---|---|---|---|---|---|
| L01 | §0 | Especificação de requisitos ausente (seção 9 de colunas, RF/RNF/T completos, telas) | Obter antes do E2 | Seguir só o doc técnico | A - bloqueia schema e critérios | a validar |
| L02 | §11.3, §12 | Texto dos critérios C1-C8 | Copiar da especificação | Redigir proposta pelo escopo do encontro | A; B se o docente não fornecer | a validar |
| L03 | §12 | Testes 1-10 (E3) e 1-11 (E4) | Copiar da especificação | Usar testes derivados do plano | A; B provisória | a validar |
| L04 | §5.7, §6 | Aprovadores de serviço | GES e COO aprovam e reprovam | Só GES aprova | A | a validar |
| L05 | §5.1 | Matriz impacto x urgência é proposta | Adotar proposta no seed | Fixar só filial+Alta=Crítica | A - tabela editável sem código | a validar |
| L06 | §3.1, §8 | Quem edita a matriz de prioridade | Só seed/migração | Rota PUT /api/matriz-prioridade | A | a validar |
| L07 | §5.3, §13 | Feriados entram no SLA | Opcional; lista vazia | Obrigatório no E5 | A | a validar |
| L08 | §7 | Sessão: duração e armazenamento | 8 h / 30 d, sessão em tabela Postgres | Sessão em memória | A | a validar |
| L09 | §4 | Subcategoria única | Por categoria | Na base inteira | A | a validar |
| L10 | §4 | Solução > resposta | Estritamente maior | Maior ou igual | A | a validar |
| L11 | §15.6 | Ordem entre prioridades nos SLAs | Crítica<=Alta<=Média<=Baixa | Sem ordem | A | a validar |
| L12 | §3.1 | Campos não listados na especificação | Adotar todos de §3.1 | Só os usados por encontro | A | a validar |
| L13 | §5.8 | 3ª reabertura | Novo chamado vinculado | Bloquear 422 | A | a validar |
| L14 | §5.2, §5.7 | Início do SLA com aprovação | Na aprovação | Na abertura | A | a validar |
| L15 | §5.7 | Campo de serviço com aprovação | servico_catalogo.exige_aprovacao | Regra por categoria | A | a validar |
| L16 | §5.1 | Alteração de prioridade (RN05) | Ação alterar_prioridade em /transicoes, N1/N2/COO, recalcula prazos | Rota própria | A | a validar |
| L17 | §5.10 | Escopo de ADM sobre chamados | Só os próprios | Todos | A - menor privilégio | a validar |
| L18 | §5.10 | Modelo de filial/setor do chamado | Gravar setor_id e filial no chamado | Derivar do solicitante | A | a validar |
| L19 | §5.7 x §6 | Conflitos de perfil (escalar, assumir, cancelar) | Interseção de §6 e §5.7 | Só §6 | A | a validar |
| L20 | §8 x §5.7 | /pausar e /retomar x transições | Delegam ao serviço de transição | Só /transicoes | A | a validar |
| L21 | §5.4 | Recálculo após pausa | Horas úteis restantes a partir da retomada | Prazo + segundos corridos | A | a validar |
| L22 | §5.5 | Alertas: encontro, base 80%, prazo, coordenador | E6; 80% em horas úteis do prazo vigente; todos os COO | Só solução | A | a validar |
| L23 | §7 | Anexos: encontro e rota | E6, GET /api/anexos/:id | E5 na abertura | A | a validar |
| L24 | §9, RF07 | Rota de notificações | GET /api/notificacoes e PATCH .../lida no E6 | Só minhas-pendencias | A | a validar |
| L25 | §8 | Conteúdo de minhas pendências | USU aguardando usuário; N1/N2 atribuídos; GES/COO aprovações | Aguardar especificação | A | a validar |
| L26 | §5.7, §5.9 | 72 h e 3 dias úteis | 72 h corridas; 3 dias úteis = 33 h úteis | 72 h úteis | A | a validar |
| L27 | §8, §10 | Rotas de voto e CSV | POST /api/artigos/:id/votos; ?formato=csv | Rotas separadas | A | a validar |
| L28 | §6, §10 | Escopo do painel | GES filtrado por setor; demais todos | Todos veem tudo | A | a validar |
| L29 | §0, §2 | schema.sql x migrations | schema.sql até E2; depois db/migrations | Só migrações | A | a validar |
| L30 | §3, §5.7 | Status com acento | Códigos sem acento, rótulo na tela | Texto com acento | A | a validar |
| L31 | §1 | Stack | Express + Knex + React/Vite (decidido pela equipe) | Fastify + Drizzle | A - adotada | adotada (decisão da equipe) |
| L32 | §8, §5.10 | Fora do escopo: 403 ou 404 | 404 | 403 | A | a validar |
| L33 | §5.6 | Ano do número do chamado | Ano em America/Sao_Paulo | UTC | A | a validar |
| L34 | §8 | Transferir ativo | Muda responsável/setor + log_auditoria | Tabela própria | A | a validar |
| L35 | §6, §8 | Quem avalia e faixa da nota | Solicitante; 1-5 | GES do setor | A | a validar |
| L36 | §5.7 | Destino do chamado Reaberto | Fila do nível do último atendente | Sempre N1 | A | a validar |
| L37 | §5.8, §5.3 | Reabertura e SLA | O tempo em Resolvido não conta: prazo de solução deslocado como numa pausa (pausa sintética `REABERTURA`) | Reiniciar o SLA do zero | A | a validar |
| L38 | §5.7 | Quantidade de status | O fluxo tem 11 status (incluindo Reprovado e Reaberto); a tabela de §5.7 lista 15 transições | Manter "10 status" do texto | A | a validar |
