# DER (Mermaid)

Campos marcados com `*` não constam na especificação e foram adotados conforme §3.1 do documento técnico (premissa L12).

```mermaid
erDiagram
  setor ||--o{ usuario : "tem"
  setor ||--o{ ativo_ti : "possui"
  setor ||--o{ chamado : "origem"
  usuario ||--o{ chamado : "solicita"
  usuario ||--o{ chamado : "atende"
  usuario ||--o{ sessao : "abre"
  usuario ||--o{ token_recuperacao : "recebe"
  usuario ||--o{ notificacao : "recebe"
  usuario ||--o{ log_auditoria : "gera"
  usuario ||--o{ mensagem : "escreve"
  usuario ||--o{ artigo_conhecimento : "autor"
  usuario ||--o{ voto_artigo : "vota"
  servico_catalogo ||--o{ chamado : "classifica"
  ativo_ti |o--o{ chamado : "refere"
  parametro_sla ||--o{ matriz_prioridade : "define"
  parametro_sla ||--o{ chamado : "prazos"
  chamado ||--o{ chamado_historico : "registra"
  chamado ||--o{ chamado_pausa : "pausa"
  chamado ||--o{ mensagem : "tem"
  chamado ||--o{ anexo : "tem"
  mensagem |o--o{ anexo : "contém"
  chamado ||--o{ notificacao : "gera"
  chamado ||--o| avaliacao : "recebe"
  chamado |o--o{ chamado : "chamado_origem_id*"
  artigo_conhecimento ||--o{ voto_artigo : "recebe"

  setor { int id_setor PK
          string sigla_setor UK
          string filial
          string status_setor }
  usuario { int id_usuario PK
            string email UK
            string matricula UK
            string perfil_acesso
            int tentativas_login
            timestamptz bloqueado_ate
            int versao "*" }
  token_recuperacao { int id_token PK
                      string hash_token "*"
                      timestamptz expira_em
                      timestamptz usado_em }
  sequencia_chamado { int ano PK "*"
                      int ultimo_numero }
  chamado { int id_chamado PK
            string numero_chamado UK
            string status_chamado
            string prioridade
            timestamptz prazo_resposta
            timestamptz prazo_solucao
            int versao "*"
            int chamado_origem_id FK "*"
            bool alerta_80_enviado "*"
            bool alerta_vencido_enviado "*"
            timestamptz ultima_atualizacao_status "*" }
  chamado_pausa { int id_pausa PK
                  timestamptz inicio_pausa
                  timestamptz fim_pausa
                  int segundos_pausados "*" }
  matriz_prioridade { string impacto PK "*"
                      string urgencia PK
                      string prioridade }
  servico_catalogo { int id_servico PK
                     bool sla_proprio
                     bool exige_aprovacao "*" }
  artigo_conhecimento { int id_artigo PK
                        string visibilidade
                        int votos_util_sim
                        int votos_util_nao }
```

Tabelas auxiliares adotadas: `sessao` (L08), `voto_artigo` (L27). `feriado` (desafio opcional) fica fora até L07 virar obrigatório.
