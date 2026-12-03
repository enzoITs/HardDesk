import { useState, type FormEvent, type ReactNode } from 'react';
import { api, camposErro, msgErro, qs, type Pagina, type Usuario } from '../api';
import { PERFIL, PRIORIDADE } from '../rotulos';
import { Alerta, Campo, Modal, Paginador, useCarregar } from '../ui';

type Item = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
interface CampoDef { chave: string; rotulo: string; tipo?: 'text' | 'number' | 'date' | 'check' | 'select'; opcoes?: { valor: string | number; rotulo: string }[]; ajuda?: string; so?: (f: Item) => boolean }
interface Setor { id_setor: number; nome_setor: string; sigla_setor: string; filial: string }

const useSetores = () => useCarregar(() => api.get<{ itens: Setor[] }>('/api/opcoes/setores'), []);
const dia = (v?: string | null) => (v ? String(v).slice(0, 10) : '');

/** Tela de cadastro genérica: lista paginada + busca + criar/editar em modal + ativar/inativar (exclusão lógica, RNF06). */
function Cadastro({ titulo, url, statusChave, idChave, colunas, campos, vazio, aoSalvarBody, extras, somenteLeitura }: {
  titulo: string; url: string; statusChave: string; idChave: string; colunas: { rotulo: string; valor: (i: Item) => ReactNode }[]; campos: CampoDef[]; vazio: Item;
  aoSalvarBody?: (f: Item) => Item; extras?: (i: Item, recarregar: () => void, avisar: (m: string) => void) => ReactNode; somenteLeitura?: boolean;
}) {
  const [pagina, setPagina] = useState(1); const [busca, setBusca] = useState(''); const [status, setStatus] = useState('');
  const [editando, setEditando] = useState<Item | 'novo' | null>(null); const [aviso, setAviso] = useState(''); const [erro, setErro] = useState('');
  const { dados, erro: e, recarregar } = useCarregar(() => api.get<Pagina<Item>>(`${url}${qs({ pagina, busca, status })}`), [url, pagina, busca, status]);
  const alternar = async (i: Item) => {
    setErro(''); setAviso('');
    try { await api.patch(`${url}/${i[idChave]}/status`, { status: i[statusChave] === 'ATIVO' ? 'INATIVO' : 'ATIVO', versao: i.versao }); recarregar(); }
    catch (x) { setErro(msgErro(x)); recarregar(); }
  };
  return (
    <>
      <div className="linha" style={{ justifyContent: 'space-between' }}><h1>{titulo}</h1>{!somenteLeitura && <button onClick={() => setEditando('novo')}>Novo</button>}</div>
      <div className="cartao grade">
        <Campo rotulo="Buscar"><input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} /></Campo>
        <Campo rotulo="Situação"><select value={status} onChange={(e) => { setStatus(e.target.value); setPagina(1); }}><option value="">Todos</option><option value="ATIVO">Ativos</option><option value="INATIVO">Inativos</option></select></Campo>
      </div>
      <Alerta>{erro || e}</Alerta><Alerta tipo="ok">{aviso}</Alerta>
      {dados && (dados.itens.length === 0 ? <div className="cartao vazio">Nenhum registro encontrado.</div> : (
        <table><thead><tr>{colunas.map((c) => <th key={c.rotulo}>{c.rotulo}</th>)}<th>Situação</th>{!somenteLeitura && <th>Ações</th>}</tr></thead><tbody>
          {dados.itens.map((i) => (
            <tr key={i[idChave]}>
              {colunas.map((c) => <td key={c.rotulo}>{c.valor(i)}</td>)}<td>{i[statusChave] === 'ATIVO' ? 'Ativo' : 'Inativo'}</td>
              {!somenteLeitura && <td className="linha"><button className="sec" onClick={() => setEditando(i)}>Editar</button>
                <button className="sec" onClick={() => alternar(i)}>{i[statusChave] === 'ATIVO' ? 'Inativar' : 'Ativar'}</button>{extras?.(i, recarregar, setAviso)}</td>}
            </tr>
          ))}
        </tbody></table>
      ))}
      {dados && <Paginador p={dados} aoMudar={setPagina} />}
      {editando && <FormModal titulo={editando === 'novo' ? `Novo: ${titulo}` : `Editar: ${titulo}`} url={url} idChave={idChave} campos={campos} item={editando === 'novo' ? null : editando} vazio={vazio} corpo={aoSalvarBody}
        aoFechar={() => setEditando(null)} aoSalvar={() => { setEditando(null); setAviso('Registro salvo'); recarregar(); }} />}
    </>
  );
}

function FormModal({ titulo, url, idChave, campos, item, vazio, corpo, aoFechar, aoSalvar }: { titulo: string; url: string; idChave: string; campos: CampoDef[]; item: Item | null; vazio: Item; corpo?: (f: Item) => Item; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<Item>(item ? { ...vazio, ...Object.fromEntries(campos.map((c) => [c.chave, c.tipo === 'date' ? dia(item[c.chave]) : item[c.chave] ?? vazio[c.chave]])) } : vazio);
  const [campoErro, setCampoErro] = useState<Record<string, string>>({}); const [erro, setErro] = useState(''); const [enviando, setEnviando] = useState(false);
  const enviar = async (ev: FormEvent) => {
    ev.preventDefault(); setErro(''); setCampoErro({}); setEnviando(true);
    const b = corpo ? corpo(f) : f;
    try { if (item) await api.put(`${url}/${item[idChave]}`, { ...b, versao: item.versao }); else await api.post(url, b); aoSalvar(); }
    catch (x) { setErro(msgErro(x)); setCampoErro(camposErro(x)); } finally { setEnviando(false); }
  };
  return (
    <Modal titulo={titulo} aoFechar={aoFechar}>
      <form onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta>
        {campos.filter((c) => !c.so || c.so(f)).map((c) => (
          <Campo key={c.chave} rotulo={c.rotulo} erro={campoErro[c.chave]} ajuda={c.ajuda}>
            {c.tipo === 'check' ? <input type="checkbox" checked={!!f[c.chave]} onChange={(e) => setF({ ...f, [c.chave]: e.target.checked })} />
              : c.tipo === 'select' ? <select value={f[c.chave] ?? ''} onChange={(e) => setF({ ...f, [c.chave]: e.target.value })}><option value="">Selecione...</option>{c.opcoes?.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}</select>
              : <input type={c.tipo ?? 'text'} step={c.tipo === 'number' ? '0.01' : undefined} value={f[c.chave] ?? ''} onChange={(e) => setF({ ...f, [c.chave]: e.target.value })} />}
          </Campo>
        ))}
        <div className="linha fim"><button type="button" className="sec" onClick={aoFechar}>Cancelar</button><button type="submit" disabled={enviando}>Salvar</button></div>
      </form>
    </Modal>
  );
}

export function Setores() {
  return <Cadastro titulo="Setores" url="/api/setores" idChave="id_setor" statusChave="status_setor" vazio={{ nome_setor: '', sigla_setor: '', filial: '' }}
    colunas={[{ rotulo: 'Nome', valor: (i) => i.nome_setor }, { rotulo: 'Sigla', valor: (i) => i.sigla_setor }, { rotulo: 'Filial', valor: (i) => i.filial }]}
    campos={[{ chave: 'nome_setor', rotulo: 'Nome do setor' }, { chave: 'sigla_setor', rotulo: 'Sigla', ajuda: 'Letras e números, até 10.' }, { chave: 'filial', rotulo: 'Filial' }]} />;
}

export function Usuarios() {
  const setores = useSetores();
  const opcoes = setores.dados?.itens.map((s) => ({ valor: s.id_setor, rotulo: `${s.nome_setor} (${s.filial})` })) ?? [];
  return <Cadastro titulo="Usuários" url="/api/usuarios" idChave="id_usuario" statusChave="status_usuario"
    vazio={{ nome_usuario: '', email: '', matricula: '', telefone: '', perfil_acesso: '', setor_id: '' }}
    aoSalvarBody={(f) => ({ ...f, telefone: f.telefone || null })}
    colunas={[{ rotulo: 'Nome', valor: (i) => i.nome_usuario }, { rotulo: 'E-mail', valor: (i) => i.email }, { rotulo: 'Matrícula', valor: (i) => i.matricula }, { rotulo: 'Perfil', valor: (i) => PERFIL[i.perfil_acesso] }]}
    campos={[{ chave: 'nome_usuario', rotulo: 'Nome completo' }, { chave: 'email', rotulo: 'E-mail' }, { chave: 'matricula', rotulo: 'Matrícula', ajuda: 'Somente dígitos.' },
      { chave: 'telefone', rotulo: 'Telefone (opcional)', ajuda: '10 ou 11 dígitos, sem máscara.' },
      { chave: 'perfil_acesso', rotulo: 'Perfil', tipo: 'select', opcoes: Object.entries(PERFIL).map(([valor, rotulo]) => ({ valor, rotulo })) },
      { chave: 'setor_id', rotulo: 'Setor', tipo: 'select', opcoes }]}
    extras={(i, recarregar, avisar) => <button className="sec" onClick={async () => {
      if (!confirm(`Redefinir a senha de ${i.nome_usuario}? Uma senha temporária será enviada por e-mail e a troca será obrigatória.`)) return;
      try { await api.post(`/api/usuarios/${i.id_usuario}/redefinir-senha`, { versao: i.versao }); avisar('Senha redefinida; instruções enviadas por e-mail'); recarregar(); } catch (x) { avisar(msgErro(x)); }
    }}>Redefinir senha</button>} />;
}

export function Servicos() {
  return <Cadastro titulo="Catálogo de serviços" url="/api/servicos" idChave="id_servico" statusChave="status_servico"
    vazio={{ categoria: '', subcategoria: '', descricao: '', sla_proprio: false, sla_resposta_horas: '', sla_solucao_horas: '', exige_aprovacao: false }}
    aoSalvarBody={(f) => ({ ...f, descricao: f.descricao || null, sla_resposta_horas: f.sla_proprio && f.sla_resposta_horas !== '' ? Number(f.sla_resposta_horas) : null, sla_solucao_horas: f.sla_proprio && f.sla_solucao_horas !== '' ? Number(f.sla_solucao_horas) : null })}
    colunas={[{ rotulo: 'Categoria', valor: (i) => i.categoria }, { rotulo: 'Serviço', valor: (i) => i.subcategoria }, { rotulo: 'SLA próprio', valor: (i) => (i.sla_proprio ? `${i.sla_resposta_horas}h / ${i.sla_solucao_horas}h` : 'Pela prioridade') }, { rotulo: 'Aprovação', valor: (i) => (i.exige_aprovacao ? 'Exige' : 'Não') }]}
    campos={[{ chave: 'categoria', rotulo: 'Categoria' }, { chave: 'subcategoria', rotulo: 'Subcategoria / serviço' }, { chave: 'descricao', rotulo: 'Descrição (opcional)' },
      { chave: 'sla_proprio', rotulo: 'Tem SLA próprio', tipo: 'check' },
      { chave: 'sla_resposta_horas', rotulo: 'SLA de resposta (horas úteis)', tipo: 'number', so: (f) => !!f.sla_proprio },
      { chave: 'sla_solucao_horas', rotulo: 'SLA de solução (horas úteis)', tipo: 'number', so: (f) => !!f.sla_proprio },
      { chave: 'exige_aprovacao', rotulo: 'Exige aprovação do gestor', tipo: 'check' }]} />;
}

export function Ativos({ usuario }: { usuario: Usuario }) {
  const setores = useSetores();
  const resp = useCarregar(() => api.get<{ itens: { id_usuario: number; nome_usuario: string }[] }>('/api/opcoes/usuarios'), []);
  void usuario;
  const so = setores.dados?.itens.map((s) => ({ valor: s.id_setor, rotulo: `${s.nome_setor} (${s.filial})` })) ?? [];
  const ru = resp.dados?.itens.map((u) => ({ valor: u.id_usuario, rotulo: u.nome_usuario })) ?? [];
  return <Cadastro titulo="Inventário de ativos" url="/api/ativos" idChave="id_ativo" statusChave="status_ativo"
    vazio={{ numero_patrimonio: '', numero_serie: '', tipo_ativo: '', descricao: '', setor_id: '', responsavel_id: '', data_aquisicao: '', data_fim_garantia: '' }}
    aoSalvarBody={(f) => ({ ...f, descricao: f.descricao || null, responsavel_id: f.responsavel_id ? Number(f.responsavel_id) : null })}
    colunas={[{ rotulo: 'Patrimônio', valor: (i) => i.numero_patrimonio }, { rotulo: 'Tipo', valor: (i) => i.tipo_ativo }, { rotulo: 'Série', valor: (i) => i.numero_serie }, { rotulo: 'Garantia até', valor: (i) => dia(i.data_fim_garantia).split('-').reverse().join('/') }]}
    campos={[{ chave: 'numero_patrimonio', rotulo: 'Nº de patrimônio' }, { chave: 'numero_serie', rotulo: 'Nº de série' }, { chave: 'tipo_ativo', rotulo: 'Tipo' }, { chave: 'descricao', rotulo: 'Descrição (opcional)' },
      { chave: 'setor_id', rotulo: 'Setor', tipo: 'select', opcoes: so }, { chave: 'responsavel_id', rotulo: 'Responsável (opcional)', tipo: 'select', opcoes: ru },
      { chave: 'data_aquisicao', rotulo: 'Data de aquisição', tipo: 'date' }, { chave: 'data_fim_garantia', rotulo: 'Fim da garantia', tipo: 'date' }]} />;
}

interface Param { prioridade: string; sla_resposta_horas: number | string; sla_solucao_horas: number | string; versao: number }

export function ParametrosSla({ usuario }: { usuario: Usuario }) {
  const { dados, erro, recarregar } = useCarregar(() => api.get<{ parametros: Param[] }>('/api/parametros-sla'), []);
  const [linhas, setLinhas] = useState<Param[] | null>(null); const [msg, setMsg] = useState(''); const [falha, setFalha] = useState(''); const [campos, setCampos] = useState<Record<string, string>>({});
  const podeEditar = ['ADM', 'COO'].includes(usuario.perfil);
  const atual = linhas ?? dados?.parametros;
  const ordem = ['CRITICA', 'ALTA', 'MEDIA', 'BAIXA'];
  const ordenado = atual ? [...atual].sort((a, b) => ordem.indexOf(a.prioridade) - ordem.indexOf(b.prioridade)) : [];
  const salvar = async (e: FormEvent) => {
    e.preventDefault(); setMsg(''); setFalha(''); setCampos({});
    try {
      await api.put('/api/parametros-sla', { parametros: ordenado.map((p) => ({ ...p, sla_resposta_horas: Number(p.sla_resposta_horas), sla_solucao_horas: Number(p.sla_solucao_horas) })) });
      setLinhas(null); recarregar(); setMsg('Parâmetros salvos. Valem para os novos chamados e para recálculos futuros.');
    } catch (x) { setFalha(msgErro(x)); setCampos(camposErro(x)); }
  };
  const mudar = (pr: string, k: 'sla_resposta_horas' | 'sla_solucao_horas', v: string) => setLinhas(ordenado.map((p) => (p.prioridade === pr ? { ...p, [k]: v } : p)));
  return (
    <>
      <h1>Parâmetros de SLA</h1>
      <p style={{ color: 'var(--suave)' }}>Horas úteis (seg-sex, 07h-18h). A ordem Crítica ≤ Alta ≤ Média ≤ Baixa é obrigatória.</p>
      <Alerta>{falha || erro}</Alerta><Alerta tipo="ok">{msg}</Alerta>
      <form onSubmit={salvar} noValidate>
        <table><thead><tr><th>Prioridade</th><th>Resposta (h)</th><th>Solução (h)</th><th></th></tr></thead><tbody>
          {ordenado.map((p) => (
            <tr key={p.prioridade}>
              <td>{PRIORIDADE[p.prioridade]}</td>
              <td><input aria-label={`Resposta ${PRIORIDADE[p.prioridade]}`} type="number" step="0.01" disabled={!podeEditar} value={p.sla_resposta_horas} onChange={(e) => mudar(p.prioridade, 'sla_resposta_horas', e.target.value)} /></td>
              <td><input aria-label={`Solução ${PRIORIDADE[p.prioridade]}`} type="number" step="0.01" disabled={!podeEditar} value={p.sla_solucao_horas} onChange={(e) => mudar(p.prioridade, 'sla_solucao_horas', e.target.value)} /></td>
              <td className="erro-campo">{campos[`parametros.${p.prioridade}`]}</td>
            </tr>
          ))}
        </tbody></table>
        {podeEditar && <div className="linha fim" style={{ marginTop: '.8rem' }}><button type="submit">Salvar parâmetros</button></div>}
      </form>
    </>
  );
}
