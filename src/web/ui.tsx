import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { msgErro, type Pagina } from './api';
import { PRIORIDADE, STATUS } from './rotulos';

// Roteador mínimo sobre a History API (sem dependência extra).
export function irPara(caminho: string) { history.pushState({}, '', caminho); window.dispatchEvent(new Event('navegou')); }
export function usarCaminho(): string {
  const [c, setC] = useState(location.pathname + location.search);
  useEffect(() => {
    const f = () => setC(location.pathname + location.search);
    window.addEventListener('popstate', f); window.addEventListener('navegou', f);
    return () => { window.removeEventListener('popstate', f); window.removeEventListener('navegou', f); };
  }, []);
  return c;
}
export function Link({ para, children, ...r }: { para: string; children: ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={para} {...r} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); irPara(para); }}>{children}</a>;
}

/** Carrega dados de uma função assíncrona; `recarregar` refaz a chamada. */
export function useCarregar<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [dados, setDados] = useState<T>();
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const recarregar = useCallback(() => {
    setCarregando(true);
    fn().then((d) => { setDados(d); setErro(''); }).catch((e) => setErro(msgErro(e))).finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { recarregar(); }, [recarregar]);
  return { dados, erro, carregando, recarregar, setDados };
}

export const Alerta = ({ tipo = 'erro', children }: { tipo?: 'erro' | 'ok' | 'info'; children?: ReactNode }) =>
  children ? <div className={`alerta ${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'}>{children}</div> : null;

export function Campo({ rotulo, erro, ajuda, children }: { rotulo: string; erro?: string; ajuda?: string; children: ReactNode }) {
  return (
    <label className="campo">
      <span>{rotulo}</span>
      {children}
      {ajuda && !erro && <small>{ajuda}</small>}
      {erro && <small className="erro-campo">{erro}</small>}
    </label>
  );
}

export const BadgeStatus = ({ s }: { s: string }) => <span className={`badge st-${s}`}>{STATUS[s] ?? s}</span>;
export const BadgePrioridade = ({ p }: { p: string }) => <span className={`badge pr-${p}`}>{PRIORIDADE[p] ?? p}</span>;

export function Paginador({ p, aoMudar }: { p: Pagina<unknown>; aoMudar: (n: number) => void }) {
  const total = Math.max(1, Math.ceil(p.total / p.tamanho));
  return (
    <div className="paginador">
      <span>{p.total} registro(s)</span>
      <button className="sec" disabled={p.pagina <= 1} onClick={() => aoMudar(p.pagina - 1)}>Anterior</button>
      <span>Página {p.pagina} de {total}</span>
      <button className="sec" disabled={p.pagina >= total} onClick={() => aoMudar(p.pagina + 1)}>Próxima</button>
    </div>
  );
}

export function Modal({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [aoFechar]);
  return (
    <div className="modal-fundo" onMouseDown={aoFechar}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo} onMouseDown={(e) => e.stopPropagation()}>
        <h3>{titulo}</h3>
        {children}
      </div>
    </div>
  );
}
