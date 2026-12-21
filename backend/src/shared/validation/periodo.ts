import { z } from "zod";
import { somarDias } from "../regras/datas.js";
import { data } from "./data.js";

// Período de datas vindo da URL: ?de=2026-11-01&ate=2026-11-30
export const camposDoPeriodo = { de: data("a data inicial"), ate: data("a data final") };
type Periodo = { de: string; ate: string };

// No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
export const periodoEmOrdem = (p: Periodo) => p.de <= p.ate;

// Um ano de folga: evita uma lista gigante e cobre qualquer relatório.
// Com "de" inválido o campo já foi recusado, mas o Zod ainda roda esta checagem:
// sem a guarda, somarDias lançaria erro e a API responderia 500
export const periodoAteUmAno = (p: Periodo) =>
  !z.iso.date().safeParse(p.de).success || p.ate <= somarDias(p.de, 366);
