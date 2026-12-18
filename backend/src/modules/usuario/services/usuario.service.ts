import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { IdSchema } from "../../../shared/validation/id.js";
import { PaginacaoSchema, type Pagina } from "../../../shared/validation/paginacao.js";
import { StatusSchema } from "../../colaborador/dto/colaborador.dto.js";
import { UsuarioSchema } from "../dto/usuario.dto.js";
import type {
  Acesso,
  IUsuarioGestaoRepository,
  IUsuarioService,
  RegrasUsuario,
  Usuario,
} from "../interfaces/usuario.interfaces.js";
import type { Convite } from "./convite.js";

const EMAIL_REPETIDO = "23505"; // código do Postgres para violação de UNIQUE

const REGRAS: RegrasUsuario = {
  autor(continuaAdmin) {
    if (!continuaAdmin) throw new AppError(403, "ACESSO_NEGADO", "Você não é mais um administrador ativo.");
  },
  vinculo(donoId, usuarioId) {
    if (donoId === undefined) throw new AppError(400, "COLABORADOR_INVALIDO", "Colaborador não encontrado.");
    if (donoId !== null && donoId !== usuarioId) {
      throw new AppError(409, "COLABORADOR_VINCULADO", "Esse colaborador já está ligado a outro usuário.");
    }
  },
};

// Regras de negócio da gestão de usuários. Só o ADMIN chega aqui
export class UsuarioService implements IUsuarioService {
  constructor(
    private readonly usuarioRepository: IUsuarioGestaoRepository,
    private readonly convite: Pick<Convite, "enviar">,
  ) {}

  async listar(filtro: unknown): Promise<Pagina<Usuario>> {
    const paginacao = this.validar(PaginacaoSchema, filtro);
    return { ...(await this.usuarioRepository.listar(paginacao)), ...paginacao };
  }

  async buscarPorId(id: unknown): Promise<Usuario> {
    const usuario = await this.usuarioRepository.buscarPorId(this.validar(IdSchema, id));
    if (!usuario) throw this.naoEncontrado();
    return usuario;
  }

  async criar(dados: unknown, autorId: number): Promise<Usuario & { conviteEnviado: boolean }> {
    const novo = this.validar(UsuarioSchema, dados);
    let usuario: Usuario;
    try {
      usuario = await this.usuarioRepository.criar(novo, autorId, REGRAS);
    } catch (erro) {
      throw this.traduzirEmailRepetido(erro);
    }
    // O usuário já está gravado: se o e-mail falhar, o ADMIN reenvia depois
    return { ...usuario, conviteEnviado: await this.convidar(usuario, autorId) };
  }

  async editar(id: unknown, dados: unknown, autorId: number): Promise<Usuario> {
    const usuarioId = this.validar(IdSchema, id);
    const novos = this.validar(UsuarioSchema, dados);
    if (usuarioId === autorId && novos.perfil !== "ADMIN") {
      throw new AppError(409, "PROPRIO_USUARIO", "Você não pode tirar o seu próprio acesso de administrador.");
    }

    let usuario: Usuario | null;
    try {
      usuario = await this.usuarioRepository.editar(usuarioId, novos, autorId, REGRAS);
    } catch (erro) {
      throw this.traduzirEmailRepetido(erro);
    }
    if (!usuario) throw this.naoEncontrado();
    return usuario;
  }

  async alterarStatus(id: unknown, dados: unknown, autorId: number): Promise<Usuario> {
    const usuarioId = this.validar(IdSchema, id);
    const { ativo } = this.validar(StatusSchema, dados);
    if (usuarioId === autorId && !ativo) {
      throw new AppError(409, "PROPRIO_USUARIO", "Você não pode desativar o seu próprio usuário.");
    }

    const usuario = await this.usuarioRepository.alterarStatus(usuarioId, ativo, autorId, REGRAS);
    if (!usuario) throw this.naoEncontrado();
    return usuario;
  }

  async reenviarConvite(id: unknown, autorId: number): Promise<void> {
    const usuario = await this.buscarPorId(id);
    if (!usuario.ativo) throw new AppError(409, "USUARIO_INATIVO", "Ative o usuário antes de enviar o link.");
    if (!(await this.convidar(usuario, autorId))) {
      throw new AppError(502, "ENVIO_FALHOU", "Não foi possível enviar o e-mail. Tente novamente.");
    }
  }

  async listarAcessos(id: unknown, filtro: unknown): Promise<Pagina<Acesso>> {
    const { id: usuarioId } = await this.buscarPorId(id);
    const paginacao = this.validar(PaginacaoSchema, filtro);
    return { ...(await this.usuarioRepository.listarAcessos(usuarioId, paginacao)), ...paginacao };
  }

  private async convidar(usuario: Usuario, autorId: number): Promise<boolean> {
    try {
      await this.convite.enviar(usuario);
    } catch (erro) {
      console.error("Falha ao enviar o link de senha:", erro instanceof Error ? erro.message : erro);
      return false;
    }
    await this.usuarioRepository.registrarConvite(usuario.id, autorId);
    return true;
  }

  // Devolve os dados validados, ou responde 400 com a primeira mensagem
  private validar<T>(schema: z.ZodType<T>, dados: unknown): T {
    const resultado = schema.safeParse(dados);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }

  private naoEncontrado(): AppError {
    return new AppError(404, "USUARIO_NAO_ENCONTRADO", "Usuário não encontrado.");
  }

  private traduzirEmailRepetido(erro: unknown): unknown {
    if ((erro as { code?: unknown } | null)?.code !== EMAIL_REPETIDO) return erro;
    return new AppError(409, "EMAIL_REPETIDO", "Já existe um usuário com esse e-mail.");
  }
}
