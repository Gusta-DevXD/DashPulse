import type { PoolClient } from "pg";

interface RegistroAuditoria {
  usuarioId: number; // quem fez
  acao: "CRIAR" | "EDITAR" | "EXCLUIR" | "ATIVAR" | "DESATIVAR";
  entidade: string; // ex: "Cargo"
  entidadeId: number; // qual registro foi alterado
}

// Recebe o client da transação, não o pool: assim a alteração e o registro
// são salvos juntos, ou nenhum dos dois. O "criadoEm" o banco preenche sozinho
export async function registrarAuditoria(client: PoolClient, registro: RegistroAuditoria): Promise<void> {
  await client.query(
    `INSERT INTO "LogAuditoria" ("usuarioId", acao, entidade, "entidadeId") VALUES ($1, $2, $3, $4)`,
    [registro.usuarioId, registro.acao, registro.entidade, registro.entidadeId],
  );
}
