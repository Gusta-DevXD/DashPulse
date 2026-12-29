// Regras do código enviado por e-mail no login (RF45)
import { createHmac, randomInt } from "node:crypto";
import type { Perfil } from "../../modules/auth/interfaces/auth.interfaces.js";
import { EXIGE_SEGUNDO_FATOR } from "./acesso.js";

const MINUTO = 60 * 1000;
export const DURACAO_CODIGO_MS = 10 * MINUTO;
export const DURACAO_APARELHO_MS = 30 * 24 * 60 * MINUTO; // 30 dias, sem renovar a cada uso
export const ERROS_POR_CODIGO = 5; // depois disso, o código não vale mais
export const MAXIMO_APARELHOS = 5; // por pessoa; o mais antigo sai
// Somam todos os logins da conta. Erros demais bloqueiam o código, mas não o aparelho lembrado
export const LIMITES_DA_CONTA = { errosPorDia: 20, enviosEm15Min: 5, enviosPorDia: 20 };

// Nos perfis obrigatórios, a escolha da pessoa não conta
export const precisaDeCodigo = (perfil: Perfil, pedirCodigo: boolean): boolean =>
  EXIGE_SEGUNDO_FATOR.includes(perfil) || pedirCodigo;

// 6 dígitos sorteados pelo gerador seguro. Completa com zeros: 42 vira "000042"
export const gerarCodigo = (): string => String(randomInt(1_000_000)).padStart(6, "0");

// O segredo da API entra na conta: quem copiar o banco não descobre o código testando os
// 1 milhão possíveis. O desafio também entra: o código de um login não serve em outro
export const hashDoCodigo = (codigo: string, desafioHash: string, segredo: string): string =>
  createHmac("sha256", segredo).update(`codigo-login:${desafioHash}:${codigo}`).digest("hex");
