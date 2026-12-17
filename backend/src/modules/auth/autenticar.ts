import { env } from "../../config/env.js";
import { criarAutenticar } from "./middlewares/autenticar.middleware.js";
import { TokenProvider } from "./providers/token.provider.js";
import { UsuarioRepository } from "./repositories/usuario.repository.js";

// Criados uma vez só e reaproveitados pelas rotas de todos os módulos
export const usuarioRepository = new UsuarioRepository();
export const tokenProvider = new TokenProvider(env.JWT_SECRET);

// Middleware já montado: é só importar e colocar na rota
export const autenticar = criarAutenticar(tokenProvider, usuarioRepository);
