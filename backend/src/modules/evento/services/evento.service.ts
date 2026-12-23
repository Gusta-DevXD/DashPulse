import type { z } from "zod";
import { AppError } from "../../../shared/errors/app-error.js";
import { limitesDoMes } from "../../../shared/regras/datas.js";
import { IdSchema } from "../../../shared/validation/id.js";
import type { Perfil } from "../../auth/interfaces/auth.interfaces.js";
import { EventoSchema, FiltroEventoSchema } from "../dto/evento.dto.js";
import type {
  Autor, Evento, IEventoRepository, IEventoService, Pessoa, ValidarConvidados, ValidarDono,
} from "../interfaces/evento.interfaces.js";

// Estes perfis alteram qualquer reunião; o GESTOR, só as que criou
const ALTERA_QUALQUER: readonly Perfil[] = ["ADMIN", "RH"];

// Regras das reuniões: valida a entrada e decide o que o banco encontrou na transação
export class EventoService implements IEventoService {
  // Depende só da interface, não do SQL
  constructor(private readonly eventoRepository: IEventoRepository) {}

  async listar(filtro: unknown): Promise<Evento[]> {
    const { de, ate } = limitesDoMes(this.validar(FiltroEventoSchema, filtro).mes);
    return this.eventoRepository.listar(de, ate);
  }

  listarConvidaveis(): Promise<Pessoa[]> {
    return this.eventoRepository.listarConvidaveis();
  }

  async buscarPorId(id: unknown): Promise<Evento> {
    const evento = await this.eventoRepository.buscarPorId(this.validar(IdSchema, id));
    if (!evento) throw this.naoEncontrado();
    return evento;
  }

  async criar(dados: unknown, autor: Autor): Promise<Evento> {
    return this.eventoRepository.criar(this.validar(EventoSchema, dados), autor.id, this.convidados);
  }

  async editar(id: unknown, dados: unknown, autor: Autor): Promise<Evento> {
    const eventoId = this.validar(IdSchema, id);
    const novosDados = this.validar(EventoSchema, dados);

    const evento = await this.eventoRepository.editar(eventoId, novosDados, autor.id, this.dono(autor), this.convidados);
    if (!evento) throw this.naoEncontrado();
    return evento;
  }

  async excluir(id: unknown, autor: Autor): Promise<void> {
    const excluiu = await this.eventoRepository.excluir(this.validar(IdSchema, id), autor.id, this.dono(autor));
    if (!excluiu) throw this.naoEncontrado();
  }

  // Confere, com a reunião travada, se quem pede pode alterá-la
  private dono(autor: Autor): ValidarDono {
    return (criadoPorId) => {
      if (ALTERA_QUALQUER.includes(autor.perfil) || criadoPorId === autor.id) return;
      throw new AppError(403, "EVENTO_DE_OUTRO", "Só quem marcou a reunião, o ADMIN ou o RH podem alterá-la.");
    };
  }

  // Um convidado desativado entre a escolha na tela e a gravação também cai aqui
  private readonly convidados: ValidarConvidados = (invalidos) => {
    if (invalidos.length > 0) {
      throw new AppError(409, "CONVIDADO_INVALIDO", "Há convidado inativo ou que não existe mais.");
    }
  };

  // Valida com qualquer schema e responde 400 com a mensagem do primeiro problema
  private validar<T extends z.ZodType>(schema: T, valor: unknown): z.infer<T> {
    const resultado = schema.safeParse(valor);
    if (!resultado.success) {
      throw new AppError(400, "VALIDACAO_INVALIDA", resultado.error.issues[0]!.message);
    }
    return resultado.data;
  }

  private naoEncontrado(): AppError {
    return new AppError(404, "EVENTO_NAO_ENCONTRADO", "Reunião não encontrada.");
  }
}
