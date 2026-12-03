import { useState } from 'react';
import { api, msgErro, type Chamado, type Pagina } from '../api';
import { dataHora } from '../rotulos';
import { Alerta, Link, Paginador, irPara, useCarregar } from '../ui';
import { TabelaChamados } from './Chamados';

export function FilaAtendimento({ nivel }: { nivel: 'n1' | 'n2' }) {
  const [pagina, setPagina] = useState(1); const [erro, setErro] = useState('');
  const { dados, erro: e, recarregar } = useCarregar(() => api.get<Pagina<Chamado>>(`/api/filas/${nivel}?pagina=${pagina}`), [nivel, pagina]);
  const assumir = async (c: Chamado) => {
    setErro('');
    try { await api.post(`/api/chamados/${c.id_chamado}/transicoes`, { acao: 'assumir', versao: c.versao }); irPara(`/chamados/${c.id_chamado}`); }
    catch (x) { setErro(msgErro(x)); recarregar(); }
  };
  return (
    <>
      <h1>Fila {nivel.toUpperCase()}</h1>
      <p style={{ color: 'var(--suave)' }}>Ordenada pelo prazo mais próximo de vencer.</p>
      <Alerta>{erro || e}</Alerta>
      {dados && (dados.itens.length === 0 ? <div className="cartao vazio">Fila vazia.</div> : (
        <table>
          <thead><tr><th>Número</th><th>Título</th><th>Prioridade</th><th>Prazo</th><th></th></tr></thead>
          <tbody>
            {dados.itens.map((c) => (
              <tr key={c.id_chamado}>
                <td><Link para={`/chamados/${c.id_chamado}`}>{c.numero_chamado}</Link></td><td>{c.titulo}<small> · {c.solicitante_nome}</small></td>
                <td>{c.prioridade}</td><td>{dataHora(c.data_primeira_resposta ? c.prazo_solucao : c.prazo_resposta)}</td>
                <td><button onClick={() => assumir(c)}>Assumir</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {dados && <Paginador p={dados} aoMudar={setPagina} />}
    </>
  );
}

export function Pendencias() {
  const [pagina, setPagina] = useState(1);
  const { dados, erro } = useCarregar(() => api.get<Pagina<Chamado> & { tipo: string }>(`/api/minhas-pendencias?pagina=${pagina}`), [pagina]);
  const titulo: Record<string, string> = { atribuidos: 'Chamados atribuídos a você', aprovacoes: 'Aguardando sua aprovação', aguardando_usuario: 'Aguardando sua resposta' };
  return (
    <>
      <h1>Minhas pendências</h1>
      <Alerta>{erro}</Alerta>
      {dados && <><h2>{titulo[dados.tipo]}</h2><TabelaChamados itens={dados.itens} vazio="Nada pendente. Tudo em dia." /><Paginador p={dados} aoMudar={setPagina} /></>}
    </>
  );
}

interface Notif { id_notificacao: number; chamado_id: number | null; tipo: string; mensagem: string; lida: boolean; data_hora: string }

export function Notificacoes() {
  const [pagina, setPagina] = useState(1); const [soNaoLidas, setSo] = useState(false);
  const { dados, erro, recarregar } = useCarregar(() => api.get<Pagina<Notif> & { nao_lidas: number }>(`/api/notificacoes?pagina=${pagina}${soNaoLidas ? '&lida=false' : ''}`), [pagina, soNaoLidas]);
  const abrir = async (n: Notif) => {
    if (!n.lida) { await api.patch(`/api/notificacoes/${n.id_notificacao}/lida`); window.dispatchEvent(new Event('notificacao-lida')); }
    if (n.chamado_id) irPara(`/chamados/${n.chamado_id}`); else recarregar();
  };
  return (
    <>
      <h1>Notificações</h1>
      <label className="linha" style={{ marginBottom: '.8rem' }}><input type="checkbox" checked={soNaoLidas} onChange={(e) => { setSo(e.target.checked); setPagina(1); }} /> Mostrar só não lidas</label>
      <Alerta>{erro}</Alerta>
      {dados && (dados.itens.length === 0 ? <div className="cartao vazio">Nenhuma notificação.</div> : (
        <table><thead><tr><th>Mensagem</th><th>Quando</th><th></th></tr></thead><tbody>
          {dados.itens.map((n) => (
            <tr key={n.id_notificacao} className="clicavel" onClick={() => abrir(n)} style={n.lida ? undefined : { fontWeight: 700 }}>
              <td>{n.mensagem}</td><td>{dataHora(n.data_hora)}</td><td>{n.lida ? '' : 'Nova'}</td>
            </tr>
          ))}
        </tbody></table>
      ))}
      {dados && <Paginador p={dados} aoMudar={setPagina} />}
    </>
  );
}
