import type { Perfil } from "../../modules/auth/interfaces/auth.interfaces.js";

// Só estes perfis veem CPF, contatos e salários (LGPD). A lista é de quem pode,
// e não de quem não pode: um perfil novo começa sem ver
export const VE_DADOS_RESTRITOS: readonly Perfil[] = ["ADMIN", "RH", "FINANCEIRO"];

// Quem vê esses dados sempre confirma o login com o código do e-mail
export const EXIGE_SEGUNDO_FATOR = VE_DADOS_RESTRITOS;
