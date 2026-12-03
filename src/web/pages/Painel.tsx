import { useState } from 'react';
import { api, qs, type Usuario } from '../api';
import { PRIORIDADE, dataHora, horas } from '../rotulos';
import { Alerta, Campo, Link, useCarregar } from '../ui';

interface Metrica { cumpridos: number; avaliados: number; percentual: number | null }
interface Dados {
  total_chamados: number; sla_resposta: Metrica; sla_solucao: Metrica; satisfacao: { media: number | null; avaliacoes: number };
  resolucao_primeiro_nivel: { resolvidos_sem_escalonamento: number; resolvidos: number; percentual: number | null };
  vencidos: { total: number; itens: { id_chamado: number; numero_chamado: string; prioridade: string; prazo_tipo: string; responsavel: string | null; atraso_segundos: number; prazo: string }[] };
  volume: { por_categoria: { categoria: string; total: number }[]; por_tecnico: { nome: string; total: number }[]; por_prioridade: { prioridade: string; total: number }[] };
  filtros_disponiveis: { filiais: string[]; atendentes: { id: number; nome: string }[] };
}
const pct = (v: number | null) => (v === null ? '-' : `${v.toLocaleString('pt-BR')}%`);

function Barras({ itens }: { itens: { rotulo: string; total: number }[] }) {
  const max = Math.max(1, ...itens.map((i) => i.total));
  return <div>{itens.map((i) => <div key={i.rotulo} style={{ marginBottom: '.5rem' }}><div className="linha" style={{ justifyContent: 'space-between' }}><span>{i.rotulo}</span><b>{i.total}</b></div><div className="barra"><i style={{ width: `${(i.total / max) * 100}%` }} /></div></div>)}</div>;
}

export function Painel({ usuario }: { usuario: Usuario }) {
  const [f, setF] = useState({ inicio: '', fim: '', filial: '', atendente: '' });
  const { dados: d, erro, carregando } = useCarregar(() => api.get<Dados>(`/api/painel/sla${qs(f)}`), [f.inicio, f.fim, f.filial, f.atendente]);
  return (
    <>
      <div className="linha" style={{ justifyContent: 'space-between' }}><h1>Painel de SLA</h1>
        <a href={`/api/painel/sla${qs({ ...f, formato: 'csv' })}`}><button className="sec" type="button">Exportar CSV</button></a></div>
      {usuario.perfil === 'GES' && <Alerta tipo="info">Você vê apenas os chamados do seu setor.</Alerta>}
      <div className="cartao grade">
        <Campo rotulo="De"><input type="date" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} /></Campo>
        <Campo rotulo="Até"><input type="date" value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} /></Campo>
        <Campo rotulo="Filial"><select value={f.filial} onChange={(e) => setF({ ...f, filial: e.target.value })}><option value="">Todas</option>{d?.filtros_disponiveis.filiais.map((x) => <option key={x}>{x}</option>)}</select></Campo>
        <Campo rotulo="Técnico"><select value={f.atendente} onChange={(e) => setF({ ...f, atendente: e.target.value })}><option value="">Todos</option>{d?.filtros_disponiveis.atendentes.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></Campo>
      </div>
      <Alerta>{erro}</Alerta>
      {carregando && !d && <p>Carregando...</p>}
      {d && (
        <>
          <div className="metricas" aria-label="Indicadores">
            <div className="metrica"><b>{pct(d.sla_resposta.percentual)}</b><span>SLA de resposta cumprido ({d.sla_resposta.cumpridos}/{d.sla_resposta.avaliados})</span></div>
            <div className="metrica"><b>{pct(d.sla_solucao.percentual)}</b><span>SLA de solução cumprido ({d.sla_solucao.cumpridos}/{d.sla_solucao.avaliados})</span></div>
            <div className="metrica"><b>{d.satisfacao.media?.toLocaleString('pt-BR') ?? '-'}</b><span>Satisfação média ({d.satisfacao.avaliacoes} avaliações)</span></div>
            <div className="metrica"><b>{pct(d.resolucao_primeiro_nivel.percentual)}</b><span>Resolvidos no primeiro nível</span></div>
            <div className="metrica"><b>{d.total_chamados}</b><span>Chamados no período</span></div>
          </div>
          <h2>Chamados com prazo vencido ({d.vencidos.total})</h2>
          {d.vencidos.total === 0 ? <div className="cartao vazio">Nenhum chamado vencido.</div> : (
            <table><thead><tr><th>Número</th><th>Prioridade</th><th>Prazo</th><th>Responsável</th><th>Atraso</th></tr></thead><tbody>
              {d.vencidos.itens.map((v) => <tr key={v.id_chamado}><td><Link para={`/chamados/${v.id_chamado}`}>{v.numero_chamado}</Link></td><td>{PRIORIDADE[v.prioridade]}</td>
                <td>{v.prazo_tipo === 'RESPOSTA' ? 'Resposta' : 'Solução'} · {dataHora(v.prazo)}</td><td>{v.responsavel ?? 'Sem responsável'}</td><td className="vencido">{horas(v.atraso_segundos)}</td></tr>)}
            </tbody></table>
          )}
          <div className="grade" style={{ marginTop: '1rem', alignItems: 'start' }}>
            <div className="cartao"><h3>Por categoria</h3><Barras itens={d.volume.por_categoria.map((x) => ({ rotulo: x.categoria, total: x.total }))} /></div>
            <div className="cartao"><h3>Por técnico</h3><Barras itens={d.volume.por_tecnico.map((x) => ({ rotulo: x.nome, total: x.total }))} /></div>
            <div className="cartao"><h3>Por prioridade</h3><Barras itens={d.volume.por_prioridade.map((x) => ({ rotulo: PRIORIDADE[x.prioridade], total: x.total }))} /></div>
          </div>
        </>
      )}
    </>
  );
}
