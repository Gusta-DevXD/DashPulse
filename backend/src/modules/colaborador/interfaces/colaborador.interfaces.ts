import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { ColaboradorInput, FiltroColaborador } from "../dto/colaborador.dto.js";

// Colaborador como sai do banco
export interface Colaborador {
  id: number;
  nome: string;
  cpf: string; // só números
  email: string | null;
  telefone: string | null;
  dataAdmissao: string; // AAAA-MM-DD
  tipoContrato: ColaboradorInput["tipoContrato"];
  salario: string; // texto ("3500.00") para não perder precisão
  dataFim: string | null;
  ativo: boolean;
  cargoId: number;
}

// Campos que só VE_DADOS_RESTRITOS recebe
type CampoRestrito = "salario" | "cpf" | "email" | "telefone";

// Nas consultas os dados restritos podem não vir: o GESTOR não vê
export type ColaboradorConsulta = Omit<Colaborador, CampoRestrito> & Partial<Pick<Colaborador, CampoRestrito>>;

// Uma página da listagem; total conta todos os que passam no filtro
export interface Pagina<T> {
  itens: T[];
  pagina: number;
  porPagina: number;
  total: number;
}

// O repository lê a carga horária do cargo dentro da transação e entrega para
// o service decidir, junto de como o colaborador vai ficar.
// null = o cargo não existe. Se lançar erro, nada é gravado
export type ValidarCargo = (
  cargaHorariaSemanal: number | null,
  colaborador: Pick<Colaborador, "tipoContrato" | "ativo">,
) => void;

// O login que a desativação vai bloquear. O repository entrega na transação e o service
// decide se o autor pode. Se lançar erro, nada é gravado
export type ConferirAcesso = (acesso: { proprio: boolean; perfil: Perfil; autorEhAdmin: boolean }) => void;

// O salário antes e depois da edição. "proprio": quem edita é a própria pessoa.
// Se lançar erro, nada é gravado
export type ConferirSalario = (mudanca: { proprio: boolean; anterior: string; novo: number }) => void;

// Resultado da importação. O indice é a posição na lista enviada, a partir de 0
export interface Importacao {
  importados: number; // 0 se houve erro ou se foi só conferência
  erros: { indice: number; mensagem: string }[];
}

// O repository lê, na transação, a carga horária dos cargos (por id) e os CPFs
// já cadastrados, e o service decide: true = gravar todos, false = não gravar nada
export type AvaliarImportacao = (cargas: Map<number, number>, cpfsCadastrados: Set<string>) => boolean;

// Acesso ao banco. O usuarioId vai nas alterações para a auditoria
export interface IColaboradorRepository {
  listar(filtro: FiltroColaborador): Promise<{ itens: Colaborador[]; total: number }>;
  buscarPorId(id: number): Promise<Colaborador | null>;
  criar(dados: ColaboradorInput, usuarioId: number, validarCargo: ValidarCargo): Promise<Colaborador>;
  importar(lista: ColaboradorInput[], usuarioId: number, avaliar: AvaliarImportacao): Promise<number>; // quantos gravou
  editar(
    id: number,
    dados: ColaboradorInput,
    usuarioId: number,
    validarCargo: ValidarCargo,
    conferirSalario: ConferirSalario,
  ): Promise<Colaborador | null>; // null = não existe
  alterarSalario(id: number, salario: number, usuarioId: number, conferirSalario: ConferirSalario): Promise<Colaborador | null>;
  // validarCargo só é chamado ao reativar; conferirAcesso, ao desativar quem tem login ativo
  alterarStatus(
    id: number,
    ativo: boolean,
    usuarioId: number,
    validarCargo: ValidarCargo,
    conferirAcesso: ConferirAcesso,
  ): Promise<Colaborador | null>; // null = não existe
}

// Regras de negócio. O perfil decide se os dados restritos aparecem
export interface IColaboradorService {
  listar(filtro: unknown, perfil: Perfil): Promise<Pagina<ColaboradorConsulta>>;
  buscarPorId(id: unknown, perfil: Perfil): Promise<ColaboradorConsulta>;
  criar(dados: unknown, usuarioId: number): Promise<Colaborador>;
  importar(dados: unknown, usuarioId: number): Promise<Importacao>;
  editar(id: unknown, dados: unknown, usuarioId: number): Promise<Colaborador>;
  alterarSalario(id: unknown, dados: unknown, usuarioId: number): Promise<Colaborador>;
  alterarStatus(id: unknown, dados: unknown, usuarioId: number): Promise<Colaborador>;
}
