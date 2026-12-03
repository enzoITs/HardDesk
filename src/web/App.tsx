import { useCallback, useEffect, useState } from 'react';
import { pode, type Acao } from '../server/policies/permissoes';
import { api, definirCsrf, type Usuario } from './api';
import { Link, irPara, usarCaminho } from './ui';
import { PERFIL } from './rotulos';
import { Login, Recuperacao, RedefinirSenha, TrocarSenha } from './pages/Autenticacao';
import { AbrirChamado, DetalheChamado, ListaChamados } from './pages/Chamados';
import { FilaAtendimento, Notificacoes, Pendencias } from './pages/Atendimento';
import { Ativos, ParametrosSla, Servicos, Setores, Usuarios } from './pages/Cadastros';
import { Artigos } from './pages/Artigos';
import { Painel } from './pages/Painel';

interface ItemMenu { para: string; rotulo: string; acao?: Acao; grupo: string }
const MENU: ItemMenu[] = [
  { grupo: 'Chamados', para: '/chamados', rotulo: 'Meus chamados' },
  { grupo: 'Chamados', para: '/chamados/novo', rotulo: 'Abrir chamado', acao: 'chamado.abrir' },
  { grupo: 'Chamados', para: '/aprovacoes', rotulo: 'Aprovações', acao: 'chamado.aprovar_servico' },
  { grupo: 'Chamados', para: '/pendencias', rotulo: 'Minhas pendências' },
  { grupo: 'Chamados', para: '/notificacoes', rotulo: 'Notificações' },
  { grupo: 'Atendimento', para: '/fila/n1', rotulo: 'Fila N1', acao: 'fila.n1' },
  { grupo: 'Atendimento', para: '/fila/n2', rotulo: 'Fila N2', acao: 'fila.n2' },
  { grupo: 'Atendimento', para: '/artigos', rotulo: 'Base de conhecimento', acao: 'artigo.consultar' },
  { grupo: 'Gestão', para: '/painel', rotulo: 'Painel de SLA', acao: 'painel.consultar' },
  { grupo: 'Cadastros', para: '/cadastros/usuarios', rotulo: 'Usuários', acao: 'usuario.gerenciar' },
  { grupo: 'Cadastros', para: '/cadastros/setores', rotulo: 'Setores', acao: 'setor.gerenciar' },
  { grupo: 'Cadastros', para: '/cadastros/servicos', rotulo: 'Catálogo de serviços', acao: 'catalogo.editar' },
  { grupo: 'Cadastros', para: '/cadastros/ativos', rotulo: 'Inventário', acao: 'inventario.consultar' },
  { grupo: 'Cadastros', para: '/cadastros/parametros-sla', rotulo: 'Parâmetros de SLA', acao: 'parametro_sla.consultar' },
];

export function App() {
  const caminho = usarCaminho();
  const [usuario, setUsuario] = useState<Usuario | null | undefined>(undefined);
  const [naoLidas, setNaoLidas] = useState(0);

  const carregarSessao = useCallback(async () => {
    try { const r = await api.get<{ usuario: Usuario; csrf_token: string }>('/api/me'); definirCsrf(r.csrf_token); setUsuario(r.usuario); }
    catch { const r = await api.get<{ csrf_token: string }>('/api/csrf'); definirCsrf(r.csrf_token); setUsuario(null); }
  }, []);
  useEffect(() => { void carregarSessao(); }, [carregarSessao]);

  useEffect(() => {
    if (!usuario) return;
    const f = () => api.get<{ total: number }>('/api/notificacoes?lida=false&tamanho=1').then((r) => setNaoLidas(r.total)).catch(() => undefined);
    void f(); const t = setInterval(f, 30000); window.addEventListener('notificacao-lida', f);
    return () => { clearInterval(t); window.removeEventListener('notificacao-lida', f); };
  }, [usuario, caminho]);

  if (usuario === undefined) return <div className="entrada">Carregando...</div>;

  const path = caminho.split('?')[0];
  const recuperar = path.match(/^\/recuperar\/(.+)$/);
  if (!usuario) {
    if (recuperar) return <RedefinirSenha token={recuperar[1]} />;
    if (path === '/recuperar') return <Recuperacao />;
    return <Login aoEntrar={async () => { await carregarSessao(); irPara('/chamados'); }} />;
  }
  if (usuario.trocar_senha) return <TrocarSenha aoConcluir={carregarSessao} />;

  const sair = async () => { await api.post('/api/logout'); setUsuario(null); const r = await api.get<{ csrf_token: string }>('/api/csrf'); definirCsrf(r.csrf_token); irPara('/'); };
  const permitidos = MENU.filter((m) => !m.acao || pode(usuario.perfil, m.acao));
  const grupos = [...new Set(permitidos.map((m) => m.grupo))];

  return (
    <div className="app">
      <nav className="lateral" aria-label="Menu principal">
        <div className="marca">HDTI</div>
        {grupos.map((g) => (
          <div key={g} style={{ display: 'contents' }}>
            <div className="grupo">{g}</div>
            {permitidos.filter((m) => m.grupo === g).map((m) => (
              <Link key={m.para} para={m.para} className={path === m.para ? 'ativo' : ''}>
                {m.rotulo}{m.para === '/notificacoes' && naoLidas > 0 && <b aria-label={`${naoLidas} não lidas`}>{naoLidas}</b>}
              </Link>
            ))}
          </div>
        ))}
        <div className="usuario">
          <div><b>{usuario.nome}</b></div><div>{PERFIL[usuario.perfil]}</div>
          <button className="sec" onClick={sair}>Sair</button>
        </div>
      </nav>
      <main>{rota(path, usuario)}</main>
    </div>
  );
}

function rota(path: string, u: Usuario) {
  let m: RegExpMatchArray | null;
  if (path === '/' || path === '/chamados') return <ListaChamados usuario={u} />;
  if (path === '/chamados/novo') return <AbrirChamado />;
  if ((m = path.match(/^\/chamados\/(\d+)$/))) return <DetalheChamado id={Number(m[1])} usuario={u} />;
  if (path === '/aprovacoes') return <ListaChamados usuario={u} titulo="Aprovações pendentes" statusFixo="AGUARDANDO_APROVACAO" />;
  if (path === '/pendencias') return <Pendencias />;
  if (path === '/notificacoes') return <Notificacoes />;
  if (path === '/fila/n1') return <FilaAtendimento nivel="n1" />;
  if (path === '/fila/n2') return <FilaAtendimento nivel="n2" />;
  if (path === '/artigos') return <Artigos usuario={u} />;
  if (path === '/painel') return <Painel usuario={u} />;
  if (path === '/cadastros/usuarios') return <Usuarios />;
  if (path === '/cadastros/setores') return <Setores />;
  if (path === '/cadastros/servicos') return <Servicos />;
  if (path === '/cadastros/ativos') return <Ativos usuario={u} />;
  if (path === '/cadastros/parametros-sla') return <ParametrosSla usuario={u} />;
  return <div className="cartao"><h1>Página não encontrada</h1><Link para="/chamados">Voltar para meus chamados</Link></div>;
}
