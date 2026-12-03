import { useEffect, useState, type FormEvent } from 'react';
import { api, camposErro, msgErro, qs, type Chamado, type Pagina, type Usuario } from '../api';
import { ACAO, IMPACTO, URGENCIA, STATUS, dataHora, horas } from '../rotulos';
import { Alerta, BadgePrioridade, BadgeStatus, Campo, Link, Modal, Paginador, irPara, useCarregar } from '../ui';

const FINAIS = ['FECHADO', 'CANCELADO', 'REPROVADO'];
const EM_ANDAMENTO = ['NOVO', 'EM_ATENDIMENTO', 'ESCALADO_N2', 'REABERTO'];

/** Prazo com destaque: vencido (vermelho) ou acima de 80% do tempo (amarelo é calculado só na lista de pendências). */
export function Prazo({ iso, ativo }: { iso: string | null; ativo: boolean }) {
  if (!iso) return <>-</>;
  const venceu = ativo && new Date(iso).getTime() < Date.now();
  return <span className={venceu ? 'vencido' : ''}>{dataHora(iso)}{venceu && ' (vencido)'}</span>;
}

export function TabelaChamados({ itens, vazio = 'Nenhum chamado encontrado.' }: { itens: Chamado[]; vazio?: string }) {
  if (!itens.length) return <div className="cartao vazio">{vazio}</div>;
  return (
    <table>
      <thead><tr><th>Número</th><th>Título</th><th>Status</th><th>Prioridade</th><th>Prazo de solução</th><th>Abertura</th></tr></thead>
      <tbody>
        {itens.map((c) => (
          <tr key={c.id_chamado} className="clicavel" onClick={() => irPara(`/chamados/${c.id_chamado}`)}>
            <td><Link para={`/chamados/${c.id_chamado}`}>{c.numero_chamado}</Link></td>
            <td>{c.titulo}{c.solicitante_nome && <small> · {c.solicitante_nome}</small>}</td>
            <td><BadgeStatus s={c.status_chamado} /></td><td><BadgePrioridade p={c.prioridade} /></td>
            <td><Prazo iso={c.prazo_solucao} ativo={EM_ANDAMENTO.includes(c.status_chamado)} /></td><td>{dataHora(c.data_abertura)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ListaChamados({ titulo = 'Meus chamados', statusFixo }: { usuario: Usuario; titulo?: string; statusFixo?: string }) {
  const [pagina, setPagina] = useState(1); const [status, setStatus] = useState(statusFixo ?? ''); const [prioridade, setPrioridade] = useState(''); const [busca, setBusca] = useState('');
  const { dados, erro, carregando } = useCarregar(() => api.get<Pagina<Chamado>>(`/api/chamados${qs({ pagina, status: statusFixo ?? status, prioridade, busca })}`), [pagina, status, prioridade, busca, statusFixo]);
  return (
    <>
      <div className="linha" style={{ justifyContent: 'space-between' }}><h1>{titulo}</h1><Link para="/chamados/novo"><button>Abrir chamado</button></Link></div>
      <div className="cartao grade">
        <Campo rotulo="Buscar por número ou título"><input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} /></Campo>
        {!statusFixo && <Campo rotulo="Status"><select value={status} onChange={(e) => { setStatus(e.target.value); setPagina(1); }}><option value="">Todos</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>}
        <Campo rotulo="Prioridade"><select value={prioridade} onChange={(e) => { setPrioridade(e.target.value); setPagina(1); }}><option value="">Todas</option><option value="CRITICA">Crítica</option><option value="ALTA">Alta</option><option value="MEDIA">Média</option><option value="BAIXA">Baixa</option></select></Campo>
      </div>
      <Alerta>{erro}</Alerta>
      {dados && <><TabelaChamados itens={dados.itens} /><Paginador p={dados} aoMudar={setPagina} /></>}
      {carregando && !dados && <p>Carregando...</p>}
    </>
  );
}

interface Servico { id_servico: number; categoria: string; subcategoria: string; exige_aprovacao: boolean; status_servico?: string }
interface Ativo { id_ativo: number; numero_patrimonio: string; tipo_ativo: string }
interface Sugestao { id_artigo: number; titulo: string; relevancia: number }

export function AbrirChamado() {
  const [f, setF] = useState({ servico_id: '', titulo: '', descricao: '', impacto: '', urgencia: '', ativo_id: '' });
  const [campos, setCampos] = useState<Record<string, string>>({}); const [erro, setErro] = useState(''); const [enviando, setEnviando] = useState(false);
  const [sug, setSug] = useState<Sugestao[]>([]);
  const servicos = useCarregar(() => api.get<Pagina<Servico>>('/api/servicos?tamanho=100&status=ATIVO'), []);
  const ativos = useCarregar(() => api.get<Pagina<Ativo>>('/api/ativos?tamanho=100').catch(() => ({ itens: [], total: 0, pagina: 1, tamanho: 100 })), []);
  const servico = servicos.dados?.itens.find((s) => String(s.id_servico) === f.servico_id);
  const set = (k: string, v: string) => setF((o) => ({ ...o, [k]: v }));

  // Sugestões da base de conhecimento enquanto o título é digitado (antes de abrir o chamado)
  useEffect(() => {
    if (f.titulo.trim().length < 3) return setSug([]);
    const t = setTimeout(() => api.get<{ itens: Sugestao[] }>(`/api/artigos/sugestoes${qs({ titulo: f.titulo })}`).then((r) => setSug(r.itens)).catch(() => setSug([])), 350);
    return () => clearTimeout(t);
  }, [f.titulo]);

  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setCampos({}); setEnviando(true);
    try {
      const { chamado: c } = await api.post<{ chamado: Chamado }>('/api/chamados', { ...f, servico_id: Number(f.servico_id) || undefined, ativo_id: f.ativo_id ? Number(f.ativo_id) : null });
      irPara(`/chamados/${c.id_chamado}`);
    } catch (x) { setErro(msgErro(x)); setCampos(camposErro(x)); } finally { setEnviando(false); }
  };
  return (
    <>
      <h1>Abrir chamado</h1>
      <form className="cartao" onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta>
        <Campo rotulo="Serviço" erro={campos.servico_id}>
          <select value={f.servico_id} onChange={(e) => set('servico_id', e.target.value)}><option value="">Selecione...</option>
            {servicos.dados?.itens.map((s) => <option key={s.id_servico} value={s.id_servico}>{s.categoria} - {s.subcategoria}</option>)}</select>
        </Campo>
        {servico?.exige_aprovacao && <Alerta tipo="info">Este serviço exige aprovação do gestor do seu setor antes de entrar na fila de atendimento.</Alerta>}
        <Campo rotulo="Título" erro={campos.titulo}><input value={f.titulo} maxLength={120} onChange={(e) => set('titulo', e.target.value)} /></Campo>
        {sug.length > 0 && (
          <div className="alerta info" aria-label="Artigos sugeridos"><b>Estes artigos podem resolver seu problema:</b>
            <ul>{sug.map((s) => <li key={s.id_artigo}><Link para={`/artigos?abrir=${s.id_artigo}`} target="_blank">{s.titulo}</Link></li>)}</ul></div>
        )}
        <Campo rotulo="Descrição" erro={campos.descricao}><textarea value={f.descricao} maxLength={4000} onChange={(e) => set('descricao', e.target.value)} /></Campo>
        <div className="grade">
          <Campo rotulo="Impacto" erro={campos.impacto}><select value={f.impacto} onChange={(e) => set('impacto', e.target.value)}><option value="">Selecione...</option>{Object.entries(IMPACTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
          <Campo rotulo="Urgência" erro={campos.urgencia}><select value={f.urgencia} onChange={(e) => set('urgencia', e.target.value)}><option value="">Selecione...</option>{Object.entries(URGENCIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
          <Campo rotulo="Ativo relacionado (opcional)" erro={campos.ativo_id}><select value={f.ativo_id} onChange={(e) => set('ativo_id', e.target.value)}><option value="">Nenhum</option>{ativos.dados?.itens.map((a) => <option key={a.id_ativo} value={a.id_ativo}>{a.numero_patrimonio} - {a.tipo_ativo}</option>)}</select></Campo>
        </div>
        <div className="linha fim"><button type="button" className="sec" onClick={() => irPara('/chamados')}>Cancelar</button><button type="submit" disabled={enviando}>Abrir chamado</button></div>
      </form>
    </>
  );
}

interface Hist { id_historico: number; data_hora: string; acao: string; status_anterior: string | null; status_novo: string | null; comentario: string | null; usuario_nome?: string | null }
interface Detalhe { chamado: Chamado; historico: Hist[]; acoes_disponiveis: string[] }
interface Anexo { id_anexo: number; nome_original: string; tamanho_bytes: number }
interface Mensagem { id_mensagem: number; autor_nome?: string; autor_id: number; tipo_mensagem: string; texto: string; data_hora: string; anexos: Anexo[] }

// Campos pedidos por cada ação (espelha a tabela de §5.7 do servidor; quem valida de fato é a API)
const FORM_ACAO: Record<string, { comentario?: 'obrigatorio' | 'opcional'; campos?: { chave: string; rotulo: string; tipo?: 'texto' | 'numero' | 'area' | 'prioridade' | 'atendente' }[] }> = {
  aprovar: { comentario: 'opcional' }, reprovar: { comentario: 'obrigatorio' }, cancelar: { comentario: 'obrigatorio' }, assumir: {}, retomar: { comentario: 'opcional' },
  aguardar_usuario: { comentario: 'obrigatorio' }, aguardar_terceiro: { campos: [{ chave: 'protocolo', rotulo: 'Protocolo do terceiro' }], comentario: 'opcional' },
  escalar: { campos: [{ chave: 'motivo', rotulo: 'Motivo do escalonamento', tipo: 'area' }, { chave: 'testes_realizados', rotulo: 'Testes realizados', tipo: 'area' }] },
  resolver: { campos: [{ chave: 'solucao', rotulo: 'Solução aplicada', tipo: 'area' }, { chave: 'causa', rotulo: 'Causa' }, { chave: 'tempo_gasto_minutos', rotulo: 'Tempo gasto (minutos)', tipo: 'numero' }] },
  alterar_prioridade: { comentario: 'obrigatorio', campos: [{ chave: 'prioridade', rotulo: 'Nova prioridade', tipo: 'prioridade' }] },
  redistribuir: { campos: [{ chave: 'atendente_id', rotulo: 'Novo atendente', tipo: 'atendente' }], comentario: 'opcional' },
};

export function DetalheChamado({ id, usuario }: { id: number; usuario: Usuario }) {
  const det = useCarregar(() => api.get<Detalhe>(`/api/chamados/${id}`), [id]);
  const msgs = useCarregar(() => api.get<{ itens: Mensagem[] }>(`/api/chamados/${id}/mensagens`), [id]);
  const [acao, setAcao] = useState<string | null>(null); const [erro, setErro] = useState(''); const [aviso, setAviso] = useState('');
  const [reabrindo, setReabrindo] = useState(false); const [avaliando, setAvaliando] = useState(false);
  const c = det.dados?.chamado;
  const TI = ['N1', 'N2', 'COO'].includes(usuario.perfil);

  const aplicar = (r: Detalhe, texto?: string) => { det.setDados(r); msgs.recarregar(); if (texto) setAviso(texto); setErro(''); };
  const recarregarComErro = (e: unknown) => { setErro(msgErro(e)); if ((e as { status?: number }).status === 409) det.recarregar(); };

  if (det.erro && !c) return <><Alerta>{det.erro}</Alerta><Link para="/chamados">Voltar</Link></>;
  if (!c) return <p>Carregando...</p>;
  const { historico, acoes_disponiveis } = det.dados!;
  const ativo = EM_ANDAMENTO.includes(c.status_chamado);
  const ehSolicitante = c.solicitante_id === usuario.id;
  const podeReabrir = c.status_chamado === 'RESOLVIDO' && ehSolicitante;
  const podeAvaliar = acoes_disponiveis.includes('avaliar');
  const acoes = acoes_disponiveis.filter((a) => FORM_ACAO[a]);

  return (
    <>
      <p><Link para="/chamados">← Chamados</Link></p>
      <div className="linha" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>{c.numero_chamado} · {c.titulo}</h1><div className="linha"><BadgeStatus s={c.status_chamado} /><BadgePrioridade p={c.prioridade} /></div>
      </div>
      <Alerta>{erro}</Alerta><Alerta tipo="ok">{aviso}</Alerta>
      {c.chamado_origem_id && <Alerta tipo="info">Chamado aberto a partir da terceira reabertura de outro chamado. <Link para={`/chamados/${c.chamado_origem_id}`}>Ver original</Link></Alerta>}
      <div className="cartao">
        <dl className="kv">
          <dt>Serviço</dt><dd>{c.categoria} - {c.subcategoria}</dd>
          <dt>Solicitante</dt><dd>{c.solicitante_nome}</dd>
          <dt>Atendente</dt><dd>{c.atendente_nome ?? 'Ainda não atribuído'} ({c.nivel_atual})</dd>
          <dt>Impacto / urgência</dt><dd>{IMPACTO[c.impacto]} / {URGENCIA[c.urgencia]}</dd>
          <dt>Aberto em</dt><dd>{dataHora(c.data_abertura)}</dd>
          <dt>Prazo de resposta</dt><dd><Prazo iso={c.prazo_resposta} ativo={!c.data_primeira_resposta && ativo} />{c.data_primeira_resposta && ` (respondido em ${dataHora(c.data_primeira_resposta)})`}</dd>
          <dt>Prazo de solução</dt><dd><Prazo iso={c.prazo_solucao} ativo={ativo} /></dd>
          {c.protocolo_terceiro && <><dt>Protocolo do terceiro</dt><dd>{c.protocolo_terceiro}</dd></>}
          {c.qtd_reaberturas > 0 && <><dt>Reaberturas</dt><dd>{c.qtd_reaberturas}</dd></>}
          {c.solucao && <><dt>Solução</dt><dd>{c.solucao} <small>(causa: {c.causa}; {c.tempo_gasto_minutos} min)</small></dd></>}
          {c.fechado_automaticamente && <><dt>Fechamento</dt><dd>Automático, por falta de avaliação em 72 horas</dd></>}
          <dt>Descrição</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{c.descricao}</dd>
        </dl>
      </div>

      {(acoes.length > 0 || podeReabrir || podeAvaliar) && (
        <div className="cartao linha" aria-label="Ações">
          {acoes.map((a) => <button key={a} className={a === 'reprovar' || a === 'cancelar' ? 'perigo' : ''} onClick={() => { setAviso(''); setAcao(a); }}>{ACAO[a]}</button>)}
          {podeAvaliar && <button onClick={() => setAvaliando(true)}>Avaliar atendimento</button>}
          {podeReabrir && <button className="sec" onClick={() => setReabrindo(true)}>Reabrir chamado</button>}
        </div>
      )}
      {acao && <ModalAcao acao={acao} chamado={c} aoFechar={() => setAcao(null)} aoConcluir={(r) => { setAcao(null); aplicar(r, `${ACAO[acao]}: concluído`); }} aoErro={recarregarComErro} />}
      {avaliando && <ModalAvaliacao chamado={c} aoFechar={() => setAvaliando(false)} aoConcluir={(r) => { setAvaliando(false); aplicar(r, 'Obrigado pela avaliação. Chamado fechado.'); }} aoErro={recarregarComErro} />}
      {reabrindo && <ModalReabrir chamado={c} aoFechar={() => setReabrindo(false)} aoErro={recarregarComErro}
        aoConcluir={(r) => { setReabrindo(false); if (r.novo) irPara(`/chamados/${r.id}`); else aplicar(r.detalhe, 'Chamado reaberto'); }} />}

      <h2>Mensagens</h2>
      <Mensagens id={id} itens={msgs.dados?.itens ?? []} podeInterna={TI} encerrado={FINAIS.includes(c.status_chamado)} aoEnviar={() => { msgs.recarregar(); det.recarregar(); }} />

      <h2>Histórico</h2>
      <div className="cartao"><ul className="hist">
        {historico.map((h) => (
          <li key={h.id_historico}><b>{ACAO[h.acao] ?? h.acao}</b>{h.status_novo && h.status_novo !== h.status_anterior && <> → {STATUS[h.status_novo]}</>}
            <small> · {dataHora(h.data_hora)} · {h.usuario_nome ?? 'Sistema'}</small>{h.comentario && <div>{h.comentario}</div>}</li>
        ))}
      </ul></div>
    </>
  );
}

function ModalAcao({ acao, chamado, aoFechar, aoConcluir, aoErro }: { acao: string; chamado: Chamado; aoFechar: () => void; aoConcluir: (r: Detalhe) => void; aoErro: (e: unknown) => void }) {
  const cfg = FORM_ACAO[acao]; const [comentario, setComentario] = useState(''); const [dados, setDados] = useState<Record<string, string>>({});
  const [campos, setCampos] = useState<Record<string, string>>({}); const [erro, setErro] = useState(''); const [enviando, setEnviando] = useState(false);
  const atendentes = useCarregar(() => (cfg.campos?.some((x) => x.tipo === 'atendente') ? api.get<{ itens: { id_usuario: number; nome_usuario: string; perfil_acesso: string }[] }>('/api/opcoes/usuarios?perfil=N1,N2') : Promise.resolve({ itens: [] })), [acao]);
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setCampos({}); setEnviando(true);
    const d: Record<string, unknown> = { ...dados };
    if (d.tempo_gasto_minutos !== undefined && d.tempo_gasto_minutos !== '') d.tempo_gasto_minutos = Number(d.tempo_gasto_minutos);
    if (d.atendente_id) d.atendente_id = Number(d.atendente_id);
    try { aoConcluir(await api.post<Detalhe>(`/api/chamados/${chamado.id_chamado}/transicoes`, { acao, versao: chamado.versao, comentario: comentario || undefined, dados: d })); }
    catch (x) { setErro(msgErro(x)); setCampos(camposErro(x)); aoErro(x); if ((x as { status?: number }).status === 409) aoFechar(); } finally { setEnviando(false); }
  };
  return (
    <Modal titulo={ACAO[acao]} aoFechar={aoFechar}>
      <form onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta>
        {cfg.campos?.map((x) => (
          <Campo key={x.chave} rotulo={x.rotulo} erro={campos[`dados.${x.chave}`]}>
            {x.tipo === 'area' ? <textarea value={dados[x.chave] ?? ''} onChange={(e) => setDados({ ...dados, [x.chave]: e.target.value })} />
              : x.tipo === 'prioridade' ? <select value={dados[x.chave] ?? ''} onChange={(e) => setDados({ ...dados, [x.chave]: e.target.value })}><option value="">Selecione...</option><option value="CRITICA">Crítica</option><option value="ALTA">Alta</option><option value="MEDIA">Média</option><option value="BAIXA">Baixa</option></select>
              : x.tipo === 'atendente' ? <select value={dados[x.chave] ?? ''} onChange={(e) => setDados({ ...dados, [x.chave]: e.target.value })}><option value="">Selecione...</option>{atendentes.dados?.itens.filter((u) => ['N1', 'N2'].includes(u.perfil_acesso)).map((u) => <option key={u.id_usuario} value={u.id_usuario}>{u.nome_usuario} ({u.perfil_acesso})</option>)}</select>
              : <input type={x.tipo === 'numero' ? 'number' : 'text'} min={0} value={dados[x.chave] ?? ''} onChange={(e) => setDados({ ...dados, [x.chave]: e.target.value })} />}
          </Campo>
        ))}
        {cfg.comentario && <Campo rotulo={cfg.comentario === 'obrigatorio' ? 'Comentário (obrigatório)' : 'Comentário (opcional)'} erro={campos.comentario}><textarea value={comentario} onChange={(e) => setComentario(e.target.value)} /></Campo>}
        {!cfg.campos && !cfg.comentario && <p>Confirmar a ação "{ACAO[acao]}" no chamado {chamado.numero_chamado}?</p>}
        <div className="linha fim"><button type="button" className="sec" onClick={aoFechar}>Voltar</button><button type="submit" disabled={enviando}>Confirmar</button></div>
      </form>
    </Modal>
  );
}

function ModalAvaliacao({ chamado, aoFechar, aoConcluir, aoErro }: { chamado: Chamado; aoFechar: () => void; aoConcluir: (r: Detalhe) => void; aoErro: (e: unknown) => void }) {
  const [nota, setNota] = useState(0); const [comentario, setComentario] = useState(''); const [erro, setErro] = useState(''); const [campos, setCampos] = useState<Record<string, string>>({});
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setCampos({});
    try { aoConcluir(await api.post<Detalhe>(`/api/chamados/${chamado.id_chamado}/avaliacao`, { nota_atendimento: nota || undefined, comentario: comentario || null, versao: chamado.versao })); }
    catch (x) { setErro(msgErro(x)); setCampos(camposErro(x)); aoErro(x); }
  };
  return (
    <Modal titulo="Avaliar atendimento" aoFechar={aoFechar}>
      <form onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta>
        <p>Como foi o atendimento? (1 = ruim, 5 = excelente)</p>
        <div className="estrelas" role="radiogroup" aria-label="Nota">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={nota === n} className={nota === n ? 'ativo' : ''} onClick={() => setNota(n)}>{n}</button>)}</div>
        {campos.nota_atendimento && <small className="erro-campo">{campos.nota_atendimento}</small>}
        <Campo rotulo="Comentário (opcional)"><textarea value={comentario} onChange={(e) => setComentario(e.target.value)} /></Campo>
        <div className="linha fim"><button type="button" className="sec" onClick={aoFechar}>Voltar</button><button type="submit">Enviar avaliação</button></div>
      </form>
    </Modal>
  );
}

function ModalReabrir({ chamado, aoFechar, aoConcluir, aoErro }: { chamado: Chamado; aoFechar: () => void; aoConcluir: (r: { novo: boolean; id: number; detalhe: Detalhe }) => void; aoErro: (e: unknown) => void }) {
  const [motivo, setMotivo] = useState(''); const [erro, setErro] = useState(''); const [campos, setCampos] = useState<Record<string, string>>({});
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setCampos({});
    try {
      const r = await api.post<Detalhe & { novo_chamado: boolean }>(`/api/chamados/${chamado.id_chamado}/reabrir`, { comentario: motivo, versao: chamado.versao });
      aoConcluir({ novo: r.novo_chamado, id: r.chamado.id_chamado, detalhe: r });
    } catch (x) { setErro(msgErro(x)); setCampos(camposErro(x)); aoErro(x); }
  };
  return (
    <Modal titulo="Reabrir chamado" aoFechar={aoFechar}>
      <form onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta>
        <p>A reabertura vale por 5 dias após a resolução, até 2 vezes. Na terceira tentativa um novo chamado vinculado é criado.</p>
        <Campo rotulo="Motivo da reabertura" erro={campos.comentario}><textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
        <div className="linha fim"><button type="button" className="sec" onClick={aoFechar}>Voltar</button><button type="submit">Reabrir</button></div>
      </form>
    </Modal>
  );
}

function Mensagens({ id, itens, podeInterna, encerrado, aoEnviar }: { id: number; itens: Mensagem[]; podeInterna: boolean; encerrado: boolean; aoEnviar: () => void }) {
  const [texto, setTexto] = useState(''); const [interna, setInterna] = useState(false); const [arquivos, setArquivos] = useState<File[]>([]);
  const [erro, setErro] = useState(''); const [enviando, setEnviando] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setEnviando(true);
    const fd = new FormData(); fd.append('texto', texto); fd.append('tipo_mensagem', interna ? 'interna' : 'publica'); arquivos.forEach((a) => fd.append('anexos', a));
    try { await api.post(`/api/chamados/${id}/mensagens`, fd); setTexto(''); setArquivos([]); setInterna(false); aoEnviar(); } catch (x) { setErro(msgErro(x)); } finally { setEnviando(false); }
  };
  return (
    <>
      {itens.length === 0 && <div className="cartao vazio">Nenhuma mensagem ainda.</div>}
      {itens.map((m) => (
        <div key={m.id_mensagem} className={`msg ${m.tipo_mensagem === 'interna' ? 'interna' : ''}`}>
          <header>{m.autor_nome} · {dataHora(m.data_hora)}{m.tipo_mensagem === 'interna' && ' · nota interna (só a TI vê)'}</header>
          <div style={{ whiteSpace: 'pre-wrap' }}>{m.texto}</div>
          {m.anexos.map((a) => <div key={a.id_anexo}><a href={`/api/anexos/${a.id_anexo}`}>{a.nome_original}</a> <small>({Math.ceil(a.tamanho_bytes / 1024)} KB)</small></div>)}
        </div>
      ))}
      {!encerrado && (
        <form className="cartao" onSubmit={enviar} noValidate>
          <Alerta>{erro}</Alerta>
          <Campo rotulo="Nova mensagem"><textarea value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
          <Campo rotulo="Anexos (PDF, JPG ou PNG, até 5 MB cada, máx. 5)"><input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setArquivos([...(e.target.files ?? [])])} /></Campo>
          <div className="linha">
            {podeInterna && <label className="linha"><input type="checkbox" checked={interna} onChange={(e) => setInterna(e.target.checked)} /> Nota interna (invisível para o solicitante)</label>}
            <button type="submit" disabled={enviando} style={{ marginLeft: 'auto' }}>Enviar mensagem</button>
          </div>
        </form>
      )}
    </>
  );
}
