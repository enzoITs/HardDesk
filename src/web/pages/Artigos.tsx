import { useState, type FormEvent } from 'react';
import { api, camposErro, msgErro, qs, type Pagina, type Usuario } from '../api';
import { Alerta, Campo, Modal, Paginador, useCarregar } from '../ui';

interface Artigo { id_artigo: number; titulo: string; conteudo: string; visibilidade: 'publico' | 'interno'; status_artigo: string; autor_nome?: string; autor_id: number; votos_util_sim: number; votos_util_nao: number; versao: number }

export function Artigos({ usuario }: { usuario: Usuario }) {
  const [pagina, setPagina] = useState(1); const [busca, setBusca] = useState(''); const [status, setStatus] = useState('');
  const [aberto, setAberto] = useState<Artigo | null>(null); const [editando, setEditando] = useState<Artigo | 'novo' | null>(null); const [aviso, setAviso] = useState(''); const [erro, setErro] = useState('');
  const { dados, erro: e, recarregar } = useCarregar(() => api.get<Pagina<Artigo>>(`/api/artigos${qs({ pagina, busca, status })}`), [pagina, busca, status]);
  const TI = ['N1', 'N2'].includes(usuario.perfil); const coo = usuario.perfil === 'COO';

  const aprovar = async (a: Artigo) => { try { await api.post(`/api/artigos/${a.id_artigo}/aprovar`, { versao: a.versao }); setAviso('Artigo aprovado'); recarregar(); } catch (x) { setErro(msgErro(x)); } };
  const votar = async (a: Artigo, util: boolean) => { try { setAberto(await api.post<Artigo>(`/api/artigos/${a.id_artigo}/votos`, { util })); recarregar(); } catch (x) { setErro(msgErro(x)); } };

  return (
    <>
      <div className="linha" style={{ justifyContent: 'space-between' }}><h1>Base de conhecimento</h1>{TI && <button onClick={() => setEditando('novo')}>Novo artigo</button>}</div>
      <div className="cartao grade">
        <Campo rotulo="Buscar por título"><input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} /></Campo>
        {(TI || coo) && <Campo rotulo="Situação"><select value={status} onChange={(e) => { setStatus(e.target.value); setPagina(1); }}><option value="">Todas</option><option value="APROVADO">Aprovados</option><option value="PENDENTE">Pendentes de aprovação</option></select></Campo>}
      </div>
      <Alerta>{erro || e}</Alerta><Alerta tipo="ok">{aviso}</Alerta>
      {dados && (dados.itens.length === 0 ? <div className="cartao vazio">Nenhum artigo encontrado.</div> : (
        <table><thead><tr><th>Título</th><th>Visibilidade</th><th>Situação</th><th>Útil</th><th></th></tr></thead><tbody>
          {dados.itens.map((a) => (
            <tr key={a.id_artigo}>
              <td><a href="#" onClick={(ev) => { ev.preventDefault(); setAberto(a); }}>{a.titulo}</a></td>
              <td>{a.visibilidade === 'interno' ? 'Interno (TI)' : 'Público'}</td><td>{a.status_artigo === 'APROVADO' ? 'Aprovado' : 'Pendente'}</td>
              <td>👍 {a.votos_util_sim} · 👎 {a.votos_util_nao}</td>
              <td className="linha">{coo && a.status_artigo === 'PENDENTE' && <button onClick={() => aprovar(a)}>Aprovar</button>}
                {(coo || (TI && a.autor_id === usuario.id)) && <button className="sec" onClick={() => setEditando(a)}>Editar</button>}</td>
            </tr>
          ))}
        </tbody></table>
      ))}
      {dados && <Paginador p={dados} aoMudar={setPagina} />}

      {aberto && (
        <Modal titulo={aberto.titulo} aoFechar={() => setAberto(null)}>
          <p style={{ whiteSpace: 'pre-wrap' }}>{aberto.conteudo}</p>
          {aberto.status_artigo === 'APROVADO' && (
            <div className="linha"><span>Este artigo ajudou?</span><button className="sec" onClick={() => votar(aberto, true)}>Sim ({aberto.votos_util_sim})</button><button className="sec" onClick={() => votar(aberto, false)}>Não ({aberto.votos_util_nao})</button></div>
          )}
          <div className="linha fim"><button onClick={() => setAberto(null)}>Fechar</button></div>
        </Modal>
      )}
      {editando && <FormArtigo artigo={editando === 'novo' ? null : editando} aoFechar={() => setEditando(null)} aoSalvar={() => { setEditando(null); setAviso('Artigo salvo e enviado para aprovação do coordenador'); recarregar(); }} />}
    </>
  );
}

function FormArtigo({ artigo, aoFechar, aoSalvar }: { artigo: Artigo | null; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState({ titulo: artigo?.titulo ?? '', conteudo: artigo?.conteudo ?? '', visibilidade: artigo?.visibilidade ?? 'publico' });
  const [campos, setCampos] = useState<Record<string, string>>({}); const [erro, setErro] = useState('');
  const enviar = async (ev: FormEvent) => {
    ev.preventDefault(); setErro(''); setCampos({});
    try { if (artigo) await api.put(`/api/artigos/${artigo.id_artigo}`, { ...f, versao: artigo.versao }); else await api.post('/api/artigos', f); aoSalvar(); }
    catch (x) { setErro(msgErro(x)); setCampos(camposErro(x)); }
  };
  return (
    <Modal titulo={artigo ? 'Editar artigo' : 'Novo artigo'} aoFechar={aoFechar}>
      <form onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta>
        <Campo rotulo="Título" erro={campos.titulo}><input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></Campo>
        <Campo rotulo="Conteúdo" erro={campos.conteudo}><textarea style={{ minHeight: 160 }} value={f.conteudo} onChange={(e) => setF({ ...f, conteudo: e.target.value })} /></Campo>
        <Campo rotulo="Visibilidade" erro={campos.visibilidade} ajuda="Interno: só a equipe de TI enxerga."><select value={f.visibilidade} onChange={(e) => setF({ ...f, visibilidade: e.target.value as 'publico' | 'interno' })}><option value="publico">Público</option><option value="interno">Interno (TI)</option></select></Campo>
        <div className="linha fim"><button type="button" className="sec" onClick={aoFechar}>Cancelar</button><button type="submit">Salvar</button></div>
      </form>
    </Modal>
  );
}
