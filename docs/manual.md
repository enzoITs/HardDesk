# Manual do usuário - HDTI

O HDTI é o sistema de chamados de TI da empresa. Este manual explica, por perfil, o que cada pessoa vê e faz. Os prazos contam
somente em horas úteis: segunda a sexta, das 07h às 18h (horário de Brasília).

## 1. Entrar e sair

1. Abra o endereço do sistema e informe e-mail e senha. Marque **Manter conectado** para ficar 30 dias (o padrão é 8 horas).
2. Depois de 5 tentativas erradas o acesso fica bloqueado por 15 minutos.
3. No primeiro acesso, ou depois de uma redefinição feita pelo administrador, o sistema pede para trocar a senha antes de qualquer
   outra tela. A senha tem de 8 a 72 caracteres, com letras e números.
4. **Esqueci minha senha**: informe o e-mail; chega um link de uso único, válido por 60 minutos. Por segurança, a resposta é a mesma
   para e-mails cadastrados e não cadastrados.
5. **Sair** fica no rodapé do menu lateral.

## 2. Usuário (USU) e Gestor de setor (GES): pedir ajuda

### Abrir um chamado
Menu **Abrir chamado**. Preencha:

- **Serviço**: escolha o que mais se parece com o problema. Se o serviço exigir aprovação, a tela avisa.
- **Título** (5 a 120 caracteres) e **Descrição** (mínimo 10). Enquanto você digita o título, o sistema sugere artigos da base de
  conhecimento que podem resolver sozinho.
- **Impacto** (só eu, meu setor, toda a filial, toda a empresa) e **Urgência**. Os dois juntos definem a prioridade
  (Crítica, Alta, Média ou Baixa) e, com ela, os prazos.
- **Ativo relacionado** (opcional).

Ao abrir, você recebe um número no formato `CH-2026-000123`. O prazo de resposta e o de solução aparecem no detalhe.

### Acompanhar
- **Meus chamados**: lista com busca por número ou título e filtros de status e prioridade. Prazos vencidos aparecem em vermelho.
- **Detalhe**: dados, prazos, mensagens e histórico completo. Você escreve mensagens e anexa até 5 arquivos (PDF, JPG ou PNG, até 5 MB cada).
- **Minhas pendências**: o que está esperando por você (por exemplo, o técnico pediu uma informação).
- **Notificações**: avisos de mudança de status; o número ao lado do menu mostra as não lidas.

### Quando o chamado está Aguardando usuário
Responda com uma mensagem e use **Retomar** para devolver o chamado ao técnico. O relógio do prazo para enquanto o chamado aguarda você.
Sem resposta em 3 dias úteis o chamado é resolvido automaticamente.

### Resolvido: avaliar ou reabrir
- **Avaliar atendimento**: nota de 1 a 5 e comentário opcional. O chamado passa a **Fechado**. Só quem abriu o chamado avalia.
- **Reabrir chamado**: informe o motivo. Pode ser feito até 2 vezes. Na terceira tentativa o sistema abre um **novo chamado ligado ao
  original** e encerra o original. A reabertura vale por até 5 dias da resolução.
- Se ninguém avaliar em 72 horas corridas, o chamado fecha sozinho.

### Cancelar
Chamados em **Novo** podem ser cancelados por quem abriu, com justificativa.

### Só o gestor (GES)
- **Aprovações** e **Minhas pendências** listam os pedidos do seu setor que dependem da sua aprovação (por exemplo, instalação de software).
  **Aprovar** libera o chamado para a fila e só então o prazo começa a contar. **Reprovar** exige o motivo.
- **Painel de SLA** mostra apenas os chamados do seu setor.

## 3. Técnico N1 e N2: atender

- **Fila N1** / **Fila N2**: chamados prontos para atendimento, com o prazo mais próximo primeiro. **Assumir** coloca o chamado no seu nome e
  registra a primeira resposta. Outra pessoa que assumir ao mesmo tempo recebe o aviso "O chamado foi alterado por outra pessoa, atualize a tela".
- **Minhas pendências**: seus chamados em andamento.
- No detalhe, as ações dependem do status:
  - **Aguardar usuário** (com comentário) ou **Aguardar terceiro** (com o protocolo): pausam o prazo; **Retomar** recalcula o prazo de solução
    a partir da retomada, com as horas úteis que restavam.
  - **Escalar para N2** (só N1): informe o motivo e os testes realizados. O N2 assume pela **Fila N2**.
  - **Alterar prioridade**: exige justificativa e recalcula os prazos.
  - **Redistribuir** (N2 e COO): passa o chamado a outro técnico.
  - **Resolver**: solução aplicada, causa e tempo gasto em minutos.
- **Mensagens**: marque **Nota interna** para uma observação que só a TI enxerga. O solicitante nunca vê notas internas nem seus anexos.
- **Inventário**: consulta e edição de ativos, inclusive transferência de setor/responsável.
- **Base de conhecimento** (N1/N2): **Novo artigo**, público ou interno (só TI). O artigo só aparece para os demais depois da aprovação do coordenador.

Os alertas chegam em **Notificações**: aos 80% do prazo e quando vence.

## 4. Coordenador de TI (COO)

Tem as filas e o atendimento dos técnicos, mais:

- **Aprovações**: aprova ou reprova pedidos de serviço (junto com o gestor).
- **Base de conhecimento**: filtro **Pendentes de aprovação** e botão **Aprovar**.
- **Catálogo de serviços**: cria e edita serviços, com SLA próprio e exigência de aprovação.
- **Parâmetros de SLA**: horas de resposta e solução por prioridade. A ordem Crítica ≤ Alta ≤ Média ≤ Baixa é obrigatória, e a solução tem de ser maior que a resposta.
- **Painel de SLA**: percentual de resposta e solução cumpridos, chamados vencidos (com responsável e atraso), volume por categoria, técnico e prioridade,
  satisfação média e resolução no primeiro nível. Filtros de período, filial e técnico. **Exportar CSV** respeita os filtros (abre direto no Excel).

## 5. Administrador (ADM)

- **Setores** e **Usuários**: cadastro, edição e **Inativar/Ativar** (nada é apagado). Ao criar um usuário, a senha provisória é enviada por e-mail e a troca é obrigatória no primeiro acesso.
  **Redefinir senha** gera nova senha provisória.
- **Catálogo de serviços**, **Inventário** e **Parâmetros de SLA**: mesmas telas do coordenador.
- O administrador também abre chamados próprios, mas não vê os de outras pessoas.

## 6. Dúvidas comuns

| Pergunta | Resposta |
|---|---|
| Por que não vejo o chamado de um colega? | Cada pessoa vê apenas o que lhe diz respeito; o gestor vê também o setor, e a TI vê todos. |
| O prazo não andou à noite. | Só contam as horas úteis, de segunda a sexta, das 07h às 18h. |
| O chamado fechou sozinho. | Passaram 72 horas desde a resolução sem avaliação. |
| Não consigo reabrir. | Só vale a partir de Resolvido, até 5 dias, e no máximo 2 vezes. |
| Anexo recusado. | São aceitos PDF, JPG e PNG de até 5 MB; o conteúdo do arquivo é verificado, não apenas a extensão. |
