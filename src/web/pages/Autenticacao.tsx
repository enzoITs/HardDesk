import { useState, type FormEvent } from 'react';
import { api, camposErro, msgErro } from '../api';
import { Alerta, Campo, Link, irPara } from '../ui';

const Moldura = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => (
  <div className="entrada"><div className="cartao"><h1>HDTI</h1><p style={{ marginTop: -8, color: 'var(--suave)' }}>Help Desk de TI com SLA</p><h2>{titulo}</h2>{children}</div></div>
);

export function Login({ aoEntrar }: { aoEntrar: () => void }) {
  const [email, setEmail] = useState(''); const [senha, setSenha] = useState(''); const [manter, setManter] = useState(false);
  const [erro, setErro] = useState(''); const [enviando, setEnviando] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setEnviando(true);
    try { await api.post('/api/login', { email, senha, manter_conectado: manter }); aoEntrar(); } catch (x) { setErro(msgErro(x)); } finally { setEnviando(false); }
  };
  return (
    <Moldura titulo="Entrar">
      <form onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta>
        <Campo rotulo="E-mail"><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Campo>
        <Campo rotulo="Senha"><input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></Campo>
        <label className="linha" style={{ marginBottom: '.8rem' }}><input type="checkbox" checked={manter} onChange={(e) => setManter(e.target.checked)} /> Manter conectado</label>
        <button type="submit" disabled={enviando} style={{ width: '100%' }}>Entrar</button>
        <p><Link para="/recuperar">Esqueci minha senha</Link></p>
      </form>
    </Moldura>
  );
}

export function Recuperacao() {
  const [email, setEmail] = useState(''); const [msg, setMsg] = useState(''); const [erro, setErro] = useState('');
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro('');
    try { const r = await api.post<{ mensagem: string }>('/api/recuperacao', { email }); setMsg(r.mensagem); } catch (x) { setErro(msgErro(x)); }
  };
  return (
    <Moldura titulo="Recuperar senha">
      <form onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta><Alerta tipo="ok">{msg}</Alerta>
        <Campo rotulo="E-mail cadastrado"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Campo>
        <button type="submit" style={{ width: '100%' }}>Enviar instruções</button>
        <p><Link para="/">Voltar ao login</Link></p>
      </form>
    </Moldura>
  );
}

const REGRAS = 'De 8 a 72 caracteres, com letras e números.';

export function RedefinirSenha({ token }: { token: string }) {
  const [nova, setNova] = useState(''); const [conf, setConf] = useState(''); const [erro, setErro] = useState(''); const [campos, setCampos] = useState<Record<string, string>>({});
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setCampos({});
    if (nova !== conf) return setCampos({ confirmacao: 'As senhas não coincidem' });
    try { await api.post(`/api/recuperacao/${encodeURIComponent(token)}`, { nova_senha: nova }); irPara('/'); } catch (x) { setErro(msgErro(x)); setCampos(camposErro(x)); }
  };
  return (
    <Moldura titulo="Definir nova senha">
      <form onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta>
        <Campo rotulo="Nova senha" ajuda={REGRAS} erro={campos.nova_senha}><input type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} /></Campo>
        <Campo rotulo="Confirmar nova senha" erro={campos.confirmacao}><input type="password" autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} /></Campo>
        <button type="submit" style={{ width: '100%' }}>Salvar nova senha</button>
      </form>
    </Moldura>
  );
}

/** Primeiro acesso ou senha redefinida pelo administrador: troca obrigatória antes de usar o sistema. */
export function TrocarSenha({ aoConcluir }: { aoConcluir: () => void }) {
  const [atual, setAtual] = useState(''); const [nova, setNova] = useState(''); const [conf, setConf] = useState('');
  const [erro, setErro] = useState(''); const [campos, setCampos] = useState<Record<string, string>>({});
  const enviar = async (e: FormEvent) => {
    e.preventDefault(); setErro(''); setCampos({});
    if (nova !== conf) return setCampos({ confirmacao: 'As senhas não coincidem' });
    try { await api.post('/api/trocar-senha', { senha_atual: atual, nova_senha: nova }); aoConcluir(); } catch (x) { setErro(msgErro(x)); setCampos(camposErro(x)); }
  };
  return (
    <Moldura titulo="Troque sua senha para continuar">
      <form onSubmit={enviar} noValidate>
        <Alerta>{erro}</Alerta>
        <Campo rotulo="Senha atual" erro={campos.senha_atual}><input type="password" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} /></Campo>
        <Campo rotulo="Nova senha" ajuda={REGRAS} erro={campos.nova_senha}><input type="password" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} /></Campo>
        <Campo rotulo="Confirmar nova senha" erro={campos.confirmacao}><input type="password" autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} /></Campo>
        <button type="submit" style={{ width: '100%' }}>Trocar senha</button>
      </form>
    </Moldura>
  );
}
