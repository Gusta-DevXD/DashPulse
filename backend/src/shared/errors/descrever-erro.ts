import { DatabaseError } from "pg";

// Texto do erro para o log, sem dados pessoais. No erro do banco, o detalhe e às vezes a
// própria mensagem repetem o que a pessoa digitou (CPF, e-mail): ficam só o código e os nomes
export function descreverErro(erro: unknown): string {
  if (!(erro instanceof Error)) return `Erro do tipo ${typeof erro}`;

  if (erro instanceof DatabaseError) {
    // Classe 42 (ex: tabela que não existe): a mensagem fala da estrutura, não dos valores
    const mensagem = erro.code?.startsWith("42") ? erro.message : undefined;
    const partes = [erro.code, erro.table, erro.column, erro.constraint, mensagem].filter(Boolean);
    // A pilha começa pela mensagem: ficam só as linhas que apontam o código
    const pilha = (erro.stack ?? "").split("\n").filter((linha) => /^\s+at /.test(linha));
    return [`Erro do banco: ${partes.join(" | ")}`, ...pilha].join("\n");
  }

  // A pilha já traz a mensagem. Os outros campos do erro ficam de fora, menos o código
  const codigo = "code" in erro ? ` (${String(erro.code)})` : "";
  return `${erro.stack ?? erro.message}${codigo}`;
}
