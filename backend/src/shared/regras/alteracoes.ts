import type { Perfil } from "../../modules/auth/interfaces/auth.interfaces.js";
import type { AcaoAuditoria } from "../database/auditoria.js";

// Um registro da auditoria, sem os detalhes
export interface RegistroAlteracao {
  id: number;
  quando: Date; // início da transação: igual em tudo o que foi salvo junto
  autor: string; // e-mail de quem fez
  entidade: string;
  acao: AcaoAuditoria;
}

// O registro que representa a operação e quantos iguais ela gravou (na importação, as pessoas)
export type Operacao = RegistroAlteracao & { quantidade: number };

const MAXIMO = 8; // linhas em "Últimas alterações"

const CADASTRO: AcaoAuditoria[] = ["CRIAR", "EDITAR", "EXCLUIR"];
const PESSOA: AcaoAuditoria[] = ["CRIAR", "EDITAR", "ATIVAR", "DESATIVAR"]; // nunca é excluída

// Só aparece o que está aqui: entidade ou ação nova começa de fora.
// A ordem vale: numa operação com vários registros, a entidade que vem antes representa as outras
const MOSTRA: Record<string, AcaoAuditoria[]> = {
  Solicitacao: ["APROVAR", "RECUSAR"], // pedir e cancelar é do funcionário, e o Início já avisa
  Colaborador: PESSOA,
  Usuario: PESSOA,
  Ausencia: CADASTRO,
  Falta: CADASTRO,
  Exame: CADASTRO,
  AjusteHoras: CADASTRO,
  ValeColaborador: CADASTRO,
  FechamentoVale: CADASTRO,
  TipoVale: CADASTRO,
  Cargo: CADASTRO,
  Evento: CADASTRO,
  Feriado: CADASTRO,
  Horario: CADASTRO,
  Anexo: ["CRIAR", "EXCLUIR"], // por último: acompanha a falta, o exame e o atestado
};
const ORDEM = Object.keys(MOSTRA);

// O que a consulta lê: acessos, senhas e downloads, que são a maioria, nem saem do banco.
// CANCELAR não aparece, mas é lido para a regra reconhecer o cancelamento e tirar a operação inteira
export const ACOES_LIDAS: AcaoAuditoria[] = [...new Set(Object.values(MOSTRA).flat()), "CANCELAR"];

// As entidades que o perfil acompanha. Usuário é assunto só do ADMIN, como a tela de usuários
export const entidadesDe = (perfil: Perfil): string[] =>
  ORDEM.filter((entidade) => entidade !== "Usuario" || perfil === "ADMIN");

// Junta os registros de cada operação e devolve as últimas que o perfil vê.
// Os registros chegam do mais novo para o mais antigo, e as operações saem na mesma ordem
export function ultimasOperacoes(registros: RegistroAlteracao[], perfil: Perfil): Operacao[] {
  // Mesma pessoa e mesma hora de início: foi salvo junto
  const grupos = new Map<string, RegistroAlteracao[]>();
  for (const registro of registros) {
    const chave = `${registro.autor} ${registro.quando.getTime()}`;
    const grupo = grupos.get(chave);
    if (grupo) grupo.push(registro);
    else grupos.set(chave, [registro]);
  }

  const visiveis = entidadesDe(perfil);
  return [...grupos.values()]
    .map((grupo) => {
      const principal = grupo.reduce((a, b) => (ORDEM.indexOf(b.entidade) < ORDEM.indexOf(a.entidade) ? b : a));
      const iguais = grupo.filter((r) => r.entidade === principal.entidade && r.acao === principal.acao);
      return { ...principal, quantidade: iguais.length };
    })
    // Decide pelo principal: no pedido do funcionário, o anexo sai junto
    .filter(({ entidade, acao }) => visiveis.includes(entidade) && MOSTRA[entidade]!.includes(acao))
    .slice(0, MAXIMO);
}
