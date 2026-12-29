import { entidadesDe, ultimasOperacoes } from "../../../shared/regras/alteracoes.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import type { Alteracao, Descricao, IAlteracaoRepository, IAlteracaoService } from "../interfaces/alteracao.interfaces.js";

const SEM_DESCRICAO: Descricao = { tipo: null, nome: null, colaboradorId: null };

// Lê a auditoria, deixa a regra pura escolher as operações e busca o nome só das que vão aparecer
export class AlteracaoService implements IAlteracaoService {
  constructor(private readonly alteracaoRepository: IAlteracaoRepository) {}

  async listar(perfil: Perfil): Promise<Alteracao[]> {
    const registros = await this.alteracaoRepository.ultimosRegistros(entidadesDe(perfil));
    const operacoes = ultimasOperacoes(registros, perfil);

    // A importação é de várias pessoas: fica sem nome, só com a quantidade
    const deUmSo = operacoes.filter((operacao) => operacao.quantidade === 1);
    const descricoes = await this.alteracaoRepository.descrever(deUmSo.map(({ id }) => id));
    return operacoes.map(({ id, ...operacao }) => ({ ...operacao, ...(descricoes.get(id) ?? SEM_DESCRICAO) }));
  }
}
