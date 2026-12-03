-- HDTI: schema base (E2). Reprodutível do zero via `npm run db:reset`.
-- Convenções: snake_case sem acento; PK id_<entidade>; FK <entidade>_id; datas em TIMESTAMPTZ (UTC);
-- exclusão lógica por status; versao para controle otimista (§3).

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- ---------- Cadastros ----------
CREATE TABLE setor (
  id_setor      SERIAL PRIMARY KEY,
  nome_setor    VARCHAR(80)  NOT NULL,
  sigla_setor   VARCHAR(10)  NOT NULL UNIQUE CHECK (sigla_setor = upper(sigla_setor) AND sigla_setor <> ''),
  filial        VARCHAR(60)  NOT NULL,
  status_setor  VARCHAR(10)  NOT NULL DEFAULT 'ATIVO' CHECK (status_setor IN ('ATIVO','INATIVO')),
  versao        INTEGER      NOT NULL DEFAULT 1,
  criado_em     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE usuario (
  id_usuario       SERIAL PRIMARY KEY,
  nome_usuario     VARCHAR(100) NOT NULL,
  email            VARCHAR(120) NOT NULL,
  matricula        VARCHAR(10)  NOT NULL UNIQUE CHECK (matricula ~ '^[0-9]{1,10}$'),
  telefone         VARCHAR(20),
  senha_hash       VARCHAR(100) NOT NULL,
  perfil_acesso    VARCHAR(3)   NOT NULL CHECK (perfil_acesso IN ('ADM','USU','N1','N2','COO','GES')),
  setor_id         INTEGER      NOT NULL REFERENCES setor(id_setor),
  status_usuario   VARCHAR(10)  NOT NULL DEFAULT 'ATIVO' CHECK (status_usuario IN ('ATIVO','INATIVO')),
  trocar_senha     BOOLEAN      NOT NULL DEFAULT false,
  tentativas_login INTEGER      NOT NULL DEFAULT 0,
  bloqueado_ate    TIMESTAMPTZ,
  versao           INTEGER      NOT NULL DEFAULT 1,
  criado_em        TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX usuario_email_lower_uq ON usuario (lower(email));

CREATE TABLE sessao (
  id_sessao   CHAR(64) PRIMARY KEY,            -- hex de 32 bytes aleatórios
  usuario_id  INTEGER     NOT NULL REFERENCES usuario(id_usuario),
  csrf_token  CHAR(64)    NOT NULL,
  criada_em   TIMESTAMPTZ NOT NULL,
  expira_em   TIMESTAMPTZ NOT NULL
);

CREATE TABLE token_recuperacao (
  id_token    SERIAL PRIMARY KEY,
  usuario_id  INTEGER     NOT NULL REFERENCES usuario(id_usuario),
  hash_token  CHAR(64)    NOT NULL UNIQUE,     -- SHA-256 hex; o token nunca é gravado
  expira_em   TIMESTAMPTZ NOT NULL,
  usado_em    TIMESTAMPTZ,
  criado_em   TIMESTAMPTZ NOT NULL
);

CREATE TABLE log_auditoria (
  id_log          BIGSERIAL PRIMARY KEY,
  usuario_id      INTEGER REFERENCES usuario(id_usuario),
  acao            VARCHAR(40)  NOT NULL,
  tabela_afetada  VARCHAR(60)  NOT NULL,
  registro_id     VARCHAR(40)  NOT NULL,
  detalhes        JSONB,
  data_hora       TIMESTAMPTZ  NOT NULL
);

-- ---------- Catálogo, inventário, parâmetros ----------
CREATE TABLE servico_catalogo (
  id_servico         SERIAL PRIMARY KEY,
  categoria          VARCHAR(60)  NOT NULL,
  subcategoria       VARCHAR(80)  NOT NULL,
  descricao          VARCHAR(300),
  sla_proprio        BOOLEAN      NOT NULL DEFAULT false,
  sla_resposta_horas NUMERIC(6,2),
  sla_solucao_horas  NUMERIC(6,2),
  exige_aprovacao    BOOLEAN      NOT NULL DEFAULT false,
  status_servico     VARCHAR(10)  NOT NULL DEFAULT 'ATIVO' CHECK (status_servico IN ('ATIVO','INATIVO')),
  versao             INTEGER      NOT NULL DEFAULT 1,
  UNIQUE (categoria, subcategoria),
  CONSTRAINT servico_sla_proprio_ck CHECK (
    CASE WHEN sla_proprio
         THEN sla_resposta_horas IS NOT NULL AND sla_solucao_horas IS NOT NULL
              AND sla_resposta_horas > 0 AND sla_solucao_horas > sla_resposta_horas
         ELSE true END)
);

CREATE TABLE ativo_ti (
  id_ativo           SERIAL PRIMARY KEY,
  numero_patrimonio  VARCHAR(30) NOT NULL UNIQUE,
  numero_serie       VARCHAR(40) NOT NULL UNIQUE,
  tipo_ativo         VARCHAR(40) NOT NULL,
  descricao          VARCHAR(200),
  setor_id           INTEGER     NOT NULL REFERENCES setor(id_setor),
  responsavel_id     INTEGER     REFERENCES usuario(id_usuario),
  data_aquisicao     DATE        NOT NULL,
  data_fim_garantia  DATE        NOT NULL,
  status_ativo       VARCHAR(10) NOT NULL DEFAULT 'ATIVO' CHECK (status_ativo IN ('ATIVO','INATIVO')),
  versao             INTEGER     NOT NULL DEFAULT 1,
  CONSTRAINT ativo_garantia_ck CHECK (data_fim_garantia > data_aquisicao)
);

CREATE TABLE parametro_sla (
  prioridade          VARCHAR(7) PRIMARY KEY CHECK (prioridade IN ('CRITICA','ALTA','MEDIA','BAIXA')),
  sla_resposta_horas  NUMERIC(6,2) NOT NULL CHECK (sla_resposta_horas > 0),
  sla_solucao_horas   NUMERIC(6,2) NOT NULL,
  versao              INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT parametro_solucao_ck CHECK (sla_solucao_horas > sla_resposta_horas)
);

CREATE TABLE matriz_prioridade (
  impacto     VARCHAR(12) NOT NULL CHECK (impacto IN ('SO_EU','MEU_SETOR','TODA_FILIAL','TODA_EMPRESA')),
  urgencia    VARCHAR(5)  NOT NULL CHECK (urgencia IN ('BAIXA','MEDIA','ALTA')),
  prioridade  VARCHAR(7)  NOT NULL REFERENCES parametro_sla(prioridade),
  PRIMARY KEY (impacto, urgencia)
);

CREATE TABLE sequencia_chamado (
  ano            INTEGER PRIMARY KEY,
  ultimo_numero  INTEGER NOT NULL DEFAULT 0
);

-- ---------- Chamados ----------
CREATE TABLE chamado (
  id_chamado                SERIAL PRIMARY KEY,
  numero_chamado            VARCHAR(14) NOT NULL UNIQUE CHECK (numero_chamado ~ '^CH-[0-9]{4}-[0-9]{6}$'),
  titulo                    VARCHAR(120) NOT NULL,
  descricao                 TEXT NOT NULL,
  solicitante_id            INTEGER NOT NULL REFERENCES usuario(id_usuario),
  setor_id                  INTEGER NOT NULL REFERENCES setor(id_setor),
  filial                    VARCHAR(60) NOT NULL,
  servico_id                INTEGER NOT NULL REFERENCES servico_catalogo(id_servico),
  ativo_id                  INTEGER REFERENCES ativo_ti(id_ativo),
  impacto                   VARCHAR(12) NOT NULL CHECK (impacto IN ('SO_EU','MEU_SETOR','TODA_FILIAL','TODA_EMPRESA')),
  urgencia                  VARCHAR(5)  NOT NULL CHECK (urgencia IN ('BAIXA','MEDIA','ALTA')),
  prioridade                VARCHAR(7)  NOT NULL REFERENCES parametro_sla(prioridade),
  status_chamado            VARCHAR(20) NOT NULL CHECK (status_chamado IN
    ('AGUARDANDO_APROVACAO','NOVO','EM_ATENDIMENTO','AGUARDANDO_USUARIO','AGUARDANDO_TERCEIRO',
     'ESCALADO_N2','RESOLVIDO','FECHADO','REABERTO','CANCELADO','REPROVADO')),
  nivel_atual               VARCHAR(2)  NOT NULL DEFAULT 'N1' CHECK (nivel_atual IN ('N1','N2')),
  atendente_id              INTEGER REFERENCES usuario(id_usuario),
  ultimo_atendente_id       INTEGER REFERENCES usuario(id_usuario),
  data_abertura             TIMESTAMPTZ NOT NULL,
  inicio_sla                TIMESTAMPTZ,
  prazo_resposta            TIMESTAMPTZ,
  prazo_solucao             TIMESTAMPTZ,
  data_primeira_resposta    TIMESTAMPTZ,
  data_resolucao            TIMESTAMPTZ,
  data_fechamento           TIMESTAMPTZ,
  solucao                   TEXT,
  causa                     TEXT,
  tempo_gasto_minutos       INTEGER CHECK (tempo_gasto_minutos IS NULL OR tempo_gasto_minutos >= 0),
  protocolo_terceiro        VARCHAR(60),
  foi_escalado              BOOLEAN NOT NULL DEFAULT false,
  qtd_reaberturas           INTEGER NOT NULL DEFAULT 0 CHECK (qtd_reaberturas >= 0),
  chamado_origem_id         INTEGER REFERENCES chamado(id_chamado),
  fechado_automaticamente   BOOLEAN NOT NULL DEFAULT false,
  alerta_80_enviado         BOOLEAN NOT NULL DEFAULT false,
  alerta_vencido_enviado    BOOLEAN NOT NULL DEFAULT false,
  ultima_atualizacao_status TIMESTAMPTZ NOT NULL,
  versao                    INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE chamado_historico (
  id_historico     BIGSERIAL PRIMARY KEY,
  chamado_id       INTEGER NOT NULL REFERENCES chamado(id_chamado),
  data_hora        TIMESTAMPTZ NOT NULL,
  usuario_id       INTEGER REFERENCES usuario(id_usuario),   -- NULL = sistema
  acao             VARCHAR(40) NOT NULL,
  status_anterior  VARCHAR(20),
  status_novo      VARCHAR(20) NOT NULL,
  comentario       TEXT
);

CREATE TABLE chamado_pausa (
  id_pausa            SERIAL PRIMARY KEY,
  chamado_id          INTEGER NOT NULL REFERENCES chamado(id_chamado),
  tipo_pausa          VARCHAR(10) NOT NULL CHECK (tipo_pausa IN ('USUARIO','TERCEIRO','REABERTURA')),
  inicio_pausa        TIMESTAMPTZ NOT NULL,
  fim_pausa           TIMESTAMPTZ,
  segundos_pausados   INTEGER CHECK (segundos_pausados IS NULL OR segundos_pausados >= 0),
  prazo_solucao_antes TIMESTAMPTZ,
  CHECK (fim_pausa IS NULL OR fim_pausa >= inicio_pausa)
);
CREATE UNIQUE INDEX chamado_pausa_aberta_uq ON chamado_pausa (chamado_id) WHERE fim_pausa IS NULL;

CREATE TABLE mensagem (
  id_mensagem    SERIAL PRIMARY KEY,
  chamado_id     INTEGER NOT NULL REFERENCES chamado(id_chamado),
  autor_id       INTEGER NOT NULL REFERENCES usuario(id_usuario),
  tipo_mensagem  VARCHAR(8) NOT NULL CHECK (tipo_mensagem IN ('publica','interna')),
  texto          TEXT NOT NULL CHECK (length(texto) > 0),
  data_hora      TIMESTAMPTZ NOT NULL
);

CREATE TABLE anexo (
  id_anexo        SERIAL PRIMARY KEY,
  chamado_id      INTEGER NOT NULL REFERENCES chamado(id_chamado),
  mensagem_id     INTEGER REFERENCES mensagem(id_mensagem),
  nome_original   VARCHAR(200) NOT NULL,
  nome_arquivo    VARCHAR(80)  NOT NULL UNIQUE,
  tipo_mime       VARCHAR(40)  NOT NULL CHECK (tipo_mime IN ('application/pdf','image/jpeg','image/png')),
  tamanho_bytes   INTEGER NOT NULL CHECK (tamanho_bytes > 0 AND tamanho_bytes <= 5242880),
  data_hora       TIMESTAMPTZ NOT NULL
);

CREATE TABLE notificacao (
  id_notificacao  SERIAL PRIMARY KEY,
  usuario_id      INTEGER NOT NULL REFERENCES usuario(id_usuario),
  chamado_id      INTEGER REFERENCES chamado(id_chamado),
  tipo            VARCHAR(30) NOT NULL,
  mensagem        VARCHAR(300) NOT NULL,
  lida            BOOLEAN NOT NULL DEFAULT false,
  data_hora       TIMESTAMPTZ NOT NULL
);

CREATE TABLE avaliacao (
  id_avaliacao      SERIAL PRIMARY KEY,
  chamado_id        INTEGER NOT NULL UNIQUE REFERENCES chamado(id_chamado),
  usuario_id        INTEGER NOT NULL REFERENCES usuario(id_usuario),
  nota_atendimento  INTEGER NOT NULL CHECK (nota_atendimento BETWEEN 1 AND 5),
  comentario        VARCHAR(500),
  data_hora         TIMESTAMPTZ NOT NULL
);

CREATE TABLE artigo_conhecimento (
  id_artigo        SERIAL PRIMARY KEY,
  titulo           VARCHAR(150) NOT NULL,
  conteudo         TEXT NOT NULL,
  visibilidade     VARCHAR(8)  NOT NULL CHECK (visibilidade IN ('publico','interno')),
  status_artigo    VARCHAR(10) NOT NULL DEFAULT 'PENDENTE' CHECK (status_artigo IN ('PENDENTE','APROVADO','INATIVO')),
  autor_id         INTEGER NOT NULL REFERENCES usuario(id_usuario),
  aprovador_id     INTEGER REFERENCES usuario(id_usuario),
  votos_util_sim   INTEGER NOT NULL DEFAULT 0 CHECK (votos_util_sim >= 0),
  votos_util_nao   INTEGER NOT NULL DEFAULT 0 CHECK (votos_util_nao >= 0),
  versao           INTEGER NOT NULL DEFAULT 1,
  criado_em        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE voto_artigo (
  artigo_id   INTEGER NOT NULL REFERENCES artigo_conhecimento(id_artigo),
  usuario_id  INTEGER NOT NULL REFERENCES usuario(id_usuario),
  util        BOOLEAN NOT NULL,
  PRIMARY KEY (artigo_id, usuario_id)
);

-- ---------- Índices mínimos (§4) ----------
CREATE INDEX chamado_status_prazo_resposta_ix ON chamado (status_chamado, prazo_resposta);
CREATE INDEX chamado_status_prazo_solucao_ix  ON chamado (status_chamado, prazo_solucao);
CREATE INDEX chamado_solicitante_ix           ON chamado (solicitante_id);
CREATE INDEX chamado_atendente_status_ix      ON chamado (atendente_id, status_chamado);
CREATE INDEX chamado_filial_abertura_ix       ON chamado (filial, data_abertura);
CREATE INDEX chamado_historico_chamado_ix     ON chamado_historico (chamado_id, data_hora);
CREATE INDEX notificacao_usuario_lida_ix      ON notificacao (usuario_id, lida);
CREATE INDEX log_auditoria_tabela_registro_ix ON log_auditoria (tabela_afetada, registro_id);

-- ---------- Imutabilidade (§3, §4) ----------
CREATE FUNCTION bloquear_alteracao() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'tabela % é somente INSERT (operação % bloqueada)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END $$;

CREATE TRIGGER chamado_historico_imutavel BEFORE UPDATE OR DELETE ON chamado_historico
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();
CREATE TRIGGER log_auditoria_imutavel BEFORE UPDATE OR DELETE ON log_auditoria
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao();

CREATE FUNCTION bloquear_exclusao() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'exclusão física proibida em % (use status lógico)', TG_TABLE_NAME
    USING ERRCODE = 'restrict_violation';
END $$;

CREATE TRIGGER chamado_sem_delete BEFORE DELETE ON chamado
  FOR EACH ROW EXECUTE FUNCTION bloquear_exclusao();
CREATE TRIGGER usuario_sem_delete BEFORE DELETE ON usuario
  FOR EACH ROW EXECUTE FUNCTION bloquear_exclusao();
