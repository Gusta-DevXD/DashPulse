import type { PoolClient } from "pg";

export type AcaoAuditoria =
  | "CRIAR" | "EDITAR" | "EXCLUIR" | "ATIVAR" | "DESATIVAR"
  | "LOGIN" | "LOGIN_FALHOU" | "LOGOUT" | "TOKEN_REUTILIZADO"
  | "APROVAR" | "RECUSAR" | "CANCELAR" // solicitações do funcionário
  | "ENVIAR_CONVITE" | "PEDIR_SENHA" | "DEFINIR_SENHA" | "TROCAR_SENHA"
  | "ENVIAR_CODIGO" | "ATIVAR_SEGUNDO_FATOR" | "DESATIVAR_SEGUNDO_FATOR"
  | "BAIXAR"; // único caso de leitura auditada: o download de anexo (dado de saúde)

interface RegistroAuditoria {
  usuarioId: number; // quem fez
  acao: AcaoAuditoria;
  entidade: string; // ex: "Cargo"
  entidadeId: number; // qual registro foi alterado
  detalhes?: Record<string, unknown>; // ex: { anterior: {...} } na edição, { ip } no login
}

// Numa alteração, recebe o client da transação, não o pool: assim a alteração e
// o registro são salvos juntos, ou nenhum dos dois. Sem transação (login), recebe o pool.
// O "criadoEm" o banco preenche sozinho
export async function registrarAuditoria(banco: Pick<PoolClient, "query">, registro: RegistroAuditoria): Promise<void> {
  await banco.query(
    `INSERT INTO "LogAuditoria" ("usuarioId", acao, entidade, "entidadeId", detalhes) VALUES ($1, $2, $3, $4, $5)`,
    [
      registro.usuarioId, registro.acao, registro.entidade, registro.entidadeId,
      registro.detalhes ? JSON.stringify(registro.detalhes) : null,
    ],
  );
}
