import type { RequestHandler } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import type { Perfil } from "../interfaces/auth.interfaces.js";

// Recebe os perfis que podem acessar a rota e devolve o middleware.
// Ex: autorizar("ADMIN", "RH"). O tipo exige pelo menos um perfil
export function autorizar(...perfis: [Perfil, ...Perfil[]]): RequestHandler {
  return (req, _res, next) => {
    // 1. Quem preenche o req.usuario é o autenticar. Se está vazio,
    //    ou ninguém logou ou esqueceram de colocar o autenticar antes: bloqueia
    if (!req.usuario) {
      throw new AppError(401, "NAO_AUTENTICADO", "Não autenticado.");
    }

    // 2. O usuário é conhecido, mas o perfil dele não está na lista
    if (!perfis.includes(req.usuario.perfil)) {
      throw new AppError(403, "ACESSO_NEGADO", "Você não tem permissão para acessar este recurso.");
    }

    // 3. Perfil permitido, segue pra próxima função da rota
    next();
  };
}
