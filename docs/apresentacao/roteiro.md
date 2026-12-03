# Apresentação - HDTI (roteiro de 15 minutos)

Cada bloco indica o que mostrar na tela (dados do seed, senha `Senha@123`).

## 1. O problema e o escopo (2 min)
- Chamados de TI espalhados em e-mails e conversas, sem prazo claro nem prioridade.
- Objetivo: abrir, priorizar, atender e medir chamados com SLA em horas úteis.
- Seis perfis: Administrador, Usuário, Técnico N1, Técnico N2, Coordenador e Gestor de setor.

## 2. Arquitetura (2 min)
- React + Vite no navegador; Express 5 em camadas (rota, serviço, repositório); PostgreSQL com Knex.
- Pontos de projeto que sustentam as regras:
  - relógio injetável (os testes "viajam no tempo");
  - máquina de estados como tabela de dados (15 transições de §5.7);
  - permissões em um mapa único e escopo no repositório (fora do escopo, 404);
  - versão otimista (409 quando duas pessoas mexem ao mesmo tempo);
  - histórico e auditoria imutáveis (gatilhos no banco).

## 3. Demonstração ao vivo (7 min)
1. **Usuário** (`usuario@hdti.test`): abre "Computador não liga", impacto Meu setor, urgência Alta. Mostrar o número `CH-AAAA-NNNNNN`, a prioridade pela matriz e os prazos
   (resposta 1 h, solução 8 h úteis). Digitar o título e mostrar a sugestão da base de conhecimento.
2. **Gestor** (`gestor@hdti.test`): aprovar um pedido de "Instalação de software"; o prazo só começa a contar na aprovação.
3. **N1** (`n1@hdti.test`): assumir pela fila, nota interna, **Aguardar usuário**; mostrar que o prazo para. **Escalar** com motivo e testes.
4. **N2** (`n2@hdti.test`): assumir da fila N2, alterar prioridade com justificativa, **Resolver**.
5. **Usuário**: notificação de resolvido, **Avaliar** nota 5; ou **Reabrir** para mostrar o limite (3ª vez gera chamado vinculado).
6. **Coordenador** (`coord@hdti.test`): painel de SLA (percentuais, vencidos, volume), **Exportar CSV**; aprovar artigo; parâmetros de SLA com a validação da ordem.
7. **Administrador** (`admin@hdti.test`): criar usuário, ver o e-mail simulado com senha provisória, primeiro acesso com troca de senha.

## 4. Qualidade (2 min)
- Testes automatizados: unitários (horas úteis, prioridade, SLA, reabertura, máquina de estados), integração (matriz de permissões 6 perfis x rotas, escopo,
  concorrência, jobs, painel/CSV) e ponta a ponta com Playwright (8 critérios de aceite e um roteiro por perfil).
- Caso destacado: pausa e retomada. Chamado Alta aberto segunda 07h (prazo 15h) pausado às 09h e retomado terça 08h passa a vencer terça 14h.
- Caso destacado: fechamento automático em 72 h, testado alterando `data_resolucao` no banco com o relógio simulado.

## 5. Decisões e pendências (2 min)
- `PREMISSAS.md`: 41 decisões com status; as que dependem do docente (texto dos critérios, testes 1-11) estão marcadas "a validar".
- Rastreabilidade: `docs/rastreabilidade.csv` liga requisito, tarefa, tela, rota e teste.
- Próximos passos: feriados no SLA (desafio opcional), abertura de chamado por e-mail, envio real de e-mail (SMTP).

## Perguntas previstas
- *E se dois técnicos assumirem juntos?* Um recebe 409 com a mensagem de tela desatualizada (teste de concorrência).
- *Como o usuário não vê notas internas?* O filtro está no repositório, não na tela; teste de escopo de mensagens e de anexos.
- *E dados pessoais?* Serialização mínima por perfil, senhas com bcrypt custo 12, e-mails mascarados no log (RNF08).
