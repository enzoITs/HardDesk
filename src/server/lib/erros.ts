export type CodigoErro =
  | 'VALIDACAO' | 'NAO_AUTENTICADO' | 'SEM_PERMISSAO' | 'NAO_ENCONTRADO'
  | 'CONFLITO' | 'DUPLICIDADE' | 'REGRA_NEGOCIO' | 'LIMITE_REQUISICOES';

export class ErroApp extends Error {
  constructor(
    public status: number,
    public codigo: CodigoErro,
    mensagem: string,
    public campos?: Record<string, string>,
  ) {
    super(mensagem);
  }
}

export const erroValidacao = (campos: Record<string, string>, msg = 'Corrija os campos destacados') =>
  new ErroApp(400, 'VALIDACAO', msg, campos);
export const erroNaoAutenticado = (msg = 'Autenticação necessária') => new ErroApp(401, 'NAO_AUTENTICADO', msg);
export const erroSemPermissao = (msg = 'Sem permissão para esta ação') => new ErroApp(403, 'SEM_PERMISSAO', msg);
export const erroNaoEncontrado = (msg = 'Registro não encontrado') => new ErroApp(404, 'NAO_ENCONTRADO', msg);
export const erroDuplicidade = (campos: Record<string, string>, msg = 'Registro duplicado') =>
  new ErroApp(409, 'DUPLICIDADE', msg, campos);
export const erroVersao = (msg = 'O registro foi alterado por outra pessoa, atualize a tela') =>
  new ErroApp(409, 'CONFLITO', msg);
export const erroRegra = (msg: string, campos?: Record<string, string>) => new ErroApp(422, 'REGRA_NEGOCIO', msg, campos);

/** Identifica violação de UNIQUE do Postgres (23505) e devolve o nome da constraint. */
export function violacaoUnica(e: unknown): string | null {
  const x = e as { code?: string; constraint?: string };
  return x?.code === '23505' ? (x.constraint ?? '') : null;
}
