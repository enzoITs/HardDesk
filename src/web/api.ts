// Cliente HTTP: cookie de sessão + cabeçalho X-CSRF-Token em toda escrita (RNF02).
export interface ErroApi { status: number; codigo: string; mensagem: string; campos: Record<string, string> }

let csrf = '';
export const definirCsrf = (t: string) => { csrf = t; };

async function chamar<T>(metodo: string, url: string, corpo?: unknown): Promise<T> {
  const ehForm = corpo instanceof FormData;
  const r = await fetch(url, {
    method: metodo, credentials: 'same-origin',
    headers: { ...(corpo && !ehForm ? { 'Content-Type': 'application/json' } : {}), ...(metodo !== 'GET' ? { 'X-CSRF-Token': csrf } : {}) },
    body: corpo === undefined ? undefined : ehForm ? corpo : JSON.stringify(corpo),
  });
  if (r.status === 204) return undefined as T;
  const tipo = r.headers.get('content-type') ?? '';
  const dados = tipo.includes('json') ? await r.json() : await r.text();
  if (!r.ok) {
    const e = (dados as { erro?: { codigo: string; mensagem: string; campos?: Record<string, string> } }).erro;
    throw { status: r.status, codigo: e?.codigo ?? 'ERRO', mensagem: e?.mensagem ?? 'Não foi possível concluir a operação', campos: e?.campos ?? {} } satisfies ErroApi;
  }
  return dados as T;
}

export const api = {
  get: <T>(u: string) => chamar<T>('GET', u),
  post: <T>(u: string, b?: unknown) => chamar<T>('POST', u, b ?? {}),
  put: <T>(u: string, b?: unknown) => chamar<T>('PUT', u, b),
  patch: <T>(u: string, b?: unknown) => chamar<T>('PATCH', u, b ?? {}),
};

export const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const msgErro = (e: unknown) => (e as ErroApi)?.mensagem ?? 'Erro inesperado';
export const camposErro = (e: unknown) => (e as ErroApi)?.campos ?? {};

export interface Usuario { id: number; nome: string; perfil: Perfil; setor_id: number; filial: string; trocar_senha: boolean }
export type Perfil = 'ADM' | 'USU' | 'N1' | 'N2' | 'COO' | 'GES';
export interface Pagina<T> { itens: T[]; total: number; pagina: number; tamanho: number }
export interface Chamado {
  id_chamado: number; numero_chamado: string; titulo: string; descricao: string; solicitante_id: number; servico_id: number; ativo_id: number | null;
  impacto: string; urgencia: string; prioridade: string; status_chamado: string; nivel_atual: string; atendente_id: number | null;
  data_abertura: string; prazo_resposta: string | null; prazo_solucao: string | null; data_primeira_resposta: string | null; data_resolucao: string | null;
  solucao: string | null; causa: string | null; tempo_gasto_minutos: number | null; protocolo_terceiro: string | null; qtd_reaberturas: number;
  chamado_origem_id: number | null; fechado_automaticamente: boolean; versao: number; solicitante_nome?: string; atendente_nome?: string | null;
  categoria?: string; subcategoria?: string; filial: string;
}
