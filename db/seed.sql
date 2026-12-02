-- Seed de teste. Só dados fictícios. Senha de todos os usuários: Senha@123
INSERT INTO setor (nome_setor, sigla_setor, filial) VALUES
  ('Tecnologia da Informação', 'TI',  'Matriz'),
  ('Financeiro',               'FIN', 'Matriz'),
  ('Comercial',                'COM', 'Filial Rio');

INSERT INTO usuario (nome_usuario, email, matricula, telefone, senha_hash, perfil_acesso, setor_id) VALUES
  ('Ana Admin',        'admin@hdti.test',    '1001', '11900000001', '$2b$12$U3xLPxA.854qN.cehBygs.wsZex07.19RPGRAp5co8w2zsiaAzt76', 'ADM', (SELECT id_setor FROM setor WHERE sigla_setor='TI')),
  ('Ulisses Usuário',  'usuario@hdti.test',  '1002', '11900000002', '$2b$12$U3xLPxA.854qN.cehBygs.wsZex07.19RPGRAp5co8w2zsiaAzt76', 'USU', (SELECT id_setor FROM setor WHERE sigla_setor='FIN')),
  ('Úrsula Usuária',   'usuario2@hdti.test', '1003', '21900000003', '$2b$12$U3xLPxA.854qN.cehBygs.wsZex07.19RPGRAp5co8w2zsiaAzt76', 'USU', (SELECT id_setor FROM setor WHERE sigla_setor='COM')),
  ('Nando Nível 1',    'n1@hdti.test',       '1004', '11900000004', '$2b$12$U3xLPxA.854qN.cehBygs.wsZex07.19RPGRAp5co8w2zsiaAzt76', 'N1',  (SELECT id_setor FROM setor WHERE sigla_setor='TI')),
  ('Nair Nível 2',     'n2@hdti.test',       '1005', '11900000005', '$2b$12$U3xLPxA.854qN.cehBygs.wsZex07.19RPGRAp5co8w2zsiaAzt76', 'N2',  (SELECT id_setor FROM setor WHERE sigla_setor='TI')),
  ('Caio Coordenador', 'coord@hdti.test',    '1006', '11900000006', '$2b$12$U3xLPxA.854qN.cehBygs.wsZex07.19RPGRAp5co8w2zsiaAzt76', 'COO', (SELECT id_setor FROM setor WHERE sigla_setor='TI')),
  ('Gabi Gestora',     'gestor@hdti.test',   '1007', '11900000007', '$2b$12$U3xLPxA.854qN.cehBygs.wsZex07.19RPGRAp5co8w2zsiaAzt76', 'GES', (SELECT id_setor FROM setor WHERE sigla_setor='FIN')),
  ('Gil Gestor',       'gestor2@hdti.test',  '1008', '21900000008', '$2b$12$U3xLPxA.854qN.cehBygs.wsZex07.19RPGRAp5co8w2zsiaAzt76', 'GES', (SELECT id_setor FROM setor WHERE sigla_setor='COM'));

INSERT INTO parametro_sla (prioridade, sla_resposta_horas, sla_solucao_horas) VALUES
  ('CRITICA', 0.5, 4), ('ALTA', 1, 8), ('MEDIA', 4, 24), ('BAIXA', 8, 72);

INSERT INTO matriz_prioridade (impacto, urgencia, prioridade) VALUES
  ('SO_EU','BAIXA','BAIXA'),('SO_EU','MEDIA','BAIXA'),('SO_EU','ALTA','MEDIA'),
  ('MEU_SETOR','BAIXA','BAIXA'),('MEU_SETOR','MEDIA','MEDIA'),('MEU_SETOR','ALTA','ALTA'),
  ('TODA_FILIAL','BAIXA','MEDIA'),('TODA_FILIAL','MEDIA','ALTA'),('TODA_FILIAL','ALTA','CRITICA'),
  ('TODA_EMPRESA','BAIXA','ALTA'),('TODA_EMPRESA','MEDIA','CRITICA'),('TODA_EMPRESA','ALTA','CRITICA');

INSERT INTO servico_catalogo (categoria, subcategoria, descricao, sla_proprio, sla_resposta_horas, sla_solucao_horas, exige_aprovacao) VALUES
  ('Hardware', 'Computador não liga',      'Falha de energia ou boot',           false, NULL, NULL, false),
  ('Hardware', 'Impressora',               'Impressão, toner e papel',           false, NULL, NULL, false),
  ('Software', 'Instalação de software',   'Exige aprovação do gestor',          false, NULL, NULL, true),
  ('Rede',     'VPN',                      'Acesso remoto',                      false, NULL, NULL, false),
  ('Acesso',   'Reset de senha de sistema','Reset com SLA próprio',              true,  0.5,  2,    false);

INSERT INTO ativo_ti (numero_patrimonio, numero_serie, tipo_ativo, descricao, setor_id, responsavel_id, data_aquisicao, data_fim_garantia) VALUES
  ('PAT-0001', 'SN-A1', 'Notebook',   'Notebook financeiro', (SELECT id_setor FROM setor WHERE sigla_setor='FIN'), (SELECT id_usuario FROM usuario WHERE matricula='1002'), '2024-01-10', '2027-01-10'),
  ('PAT-0002', 'SN-A2', 'Impressora', 'Impressora comercial',(SELECT id_setor FROM setor WHERE sigla_setor='COM'), (SELECT id_usuario FROM usuario WHERE matricula='1003'), '2023-05-02', '2026-05-02'),
  ('PAT-0003', 'SN-A3', 'Desktop',    'Desktop TI',          (SELECT id_setor FROM setor WHERE sigla_setor='TI'),  (SELECT id_usuario FROM usuario WHERE matricula='1004'), '2024-03-15', '2027-03-15');
