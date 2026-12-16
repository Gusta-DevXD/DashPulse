/**
 * Erro de aplicação com status HTTP. A mensagem é devolvida ao cliente.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}
