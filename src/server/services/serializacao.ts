import type { Ator } from '../lib/contexto';
import type { UsuarioLinha } from '../repositories/usuarios';

// RNF08: nunca expor senha/hash. E-mail, telefone e matrícula só para quem precisa (o próprio e ADM).
export function usuarioParaApi(u: UsuarioLinha, solicitante: Pick<Ator, 'id' | 'perfil'>) {
  const base = { id_usuario: u.id_usuario, nome_usuario: u.nome_usuario, perfil_acesso: u.perfil_acesso, setor_id: u.setor_id };
  if (solicitante.perfil === 'ADM' || solicitante.id === u.id_usuario) {
    return {
      ...base, email: u.email, matricula: u.matricula, telefone: u.telefone,
      status_usuario: u.status_usuario, trocar_senha: u.trocar_senha, versao: u.versao,
    };
  }
  return base;
}
