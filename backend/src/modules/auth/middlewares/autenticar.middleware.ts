import type { RequestHandler } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import type {
  ITokenProvider,
  IUsuarioRepository,
  UsuarioAutenticado,
} from "../interfaces/auth.interfaces.js";

// Avisa o TypeScript que o req do Express pode ter o campo "usuario"
declare global {
  namespace Express {
    interface Request {
      usuario?: Omit<UsuarioAutenticado, "ativo" | "versaoSessao">;
    }
  }
}

// Recebe as dependências e devolve o middleware pronto (mesma injeção do AuthService)
export function criarAutenticar(
  // Pede só o método que usa de cada interface (ISP)
  tokenProvider: Pick<ITokenProvider, "verificarToken">,
  usuarioRepository: Pick<IUsuarioRepository, "buscarPorId">,
): RequestHandler {
  return async (req, _res, next) => {
    // 1. Pega o token do header "Authorization: Bearer <token>"
    const token = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) {
      throw new AppError(401, "TOKEN_AUSENTE", "Token não informado.");
    }

    // 2. Confere assinatura e expiração (se falhar, ele mesmo lança o 401)
    const { id, versao } = tokenProvider.verificarToken(token);

    // 3. Vai no banco: o token pode ser válido, mas o usuário ter sido apagado ou desativado,
    //    ou ter saído (logout) depois que o token foi emitido
    const usuario = await usuarioRepository.buscarPorId(id);
    if (!usuario || !usuario.ativo || usuario.versaoSessao !== versao) {
      throw new AppError(401, "TOKEN_INVALIDO", "Token inválido ou expirado.");
    }

    // 4. Guarda o usuário no req, pra o autorizar e os controllers usarem
    req.usuario = { id: usuario.id, email: usuario.email, perfil: usuario.perfil };

    // 5. Tudo certo, segue pra próxima função da rota
    next();
  };
}
