import { z } from "zod";
import { PaginacaoSchema } from "../../../shared/validation/paginacao.js";
import { semCaractereDeControle, semCaractereNulo, TEM_CARACTERE_VISIVEL } from "../../../shared/validation/texto.js";

// Aceita "12345678909" ou "123.456.789-09"
const FORMATO_CPF = /^(\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/;

// Confere os dois dígitos verificadores. Recebe só os 11 números
function cpfValido(cpf: string): boolean {
  if (/^(\d)\1{10}$/.test(cpf)) return false; // "111.111.111-11" passaria na conta

  // Cada dígito verificador é calculado a partir de todos os anteriores
  const digito = (quantidade: number) => {
    let soma = 0;
    for (let i = 0; i < quantidade; i++) soma += Number(cpf[i]) * (quantidade + 1 - i);
    return ((soma * 10) % 11) % 10;
  };
  return digito(9) === Number(cpf[9]) && digito(10) === Number(cpf[10]);
}

// Data sem hora. O mínimo barra o ano 0000, que o banco recusaria com erro 500
const data = (campo: string) =>
  z.iso
    .date(`Informe ${campo} no formato AAAA-MM-DD.`)
    .refine((valor) => valor >= "1900-01-01", `Informe ${campo} a partir de 1900.`);

// Hoje mais um ano, em AAAA-MM-DD: limite da data de admissão
function daquiAUmAno(): string {
  const data = new Date();
  data.setUTCFullYear(data.getUTCFullYear() + 1);
  return data.toISOString().slice(0, 10);
}

// O que o cliente envia para criar ou editar um colaborador
export const ColaboradorSchema = z
  .object(
    {
      nome: z
        .string("Informe o nome do colaborador.")
        .trim()
        .min(1, "Informe o nome do colaborador.")
        .max(100, "O nome deve ter no máximo 100 caracteres.")
        .regex(TEM_CARACTERE_VISIVEL, "Informe o nome do colaborador.")
        .refine(semCaractereNulo, "O nome tem um caractere inválido.")
        .refine(semCaractereDeControle, "O nome tem um caractere inválido."),

      // Gravado só com números, para o mesmo CPF não entrar duas vezes
      cpf: z
        .string("Informe o CPF.")
        .trim()
        .regex(FORMATO_CPF, "CPF inválido.")
        .transform((valor) => valor.replace(/\D/g, ""))
        .refine(cpfValido, "CPF inválido."),

      // Opcional: se não vier ou vier vazio, grava null
      email: z
        .string("O e-mail deve ser um texto.")
        .trim()
        .toLowerCase()
        .max(254, "E-mail muito longo.")
        .refine((valor) => valor === "" || z.email().safeParse(valor).success, "E-mail inválido.")
        .nullish()
        .transform((valor) => valor || null),

      // Só números e os símbolos usados em telefone, com ao menos um número
      telefone: z
        .string("O telefone deve ser um texto.")
        .trim()
        .max(20, "O telefone deve ter no máximo 20 caracteres.")
        .regex(/^[\d ()+-]*$/, "Telefone inválido.")
        .refine((valor) => valor === "" || /\d/.test(valor), "Telefone inválido.")
        .nullish()
        .transform((valor) => valor || null),

      // Calculado a cada validação, para o limite andar com o calendário
      dataAdmissao: data("a data de admissão").refine(
        (valor) => valor <= daquiAUmAno(),
        "A data de admissão não pode passar de um ano à frente.",
      ),

      tipoContrato: z.enum(["CLT", "ESTAGIO"], "O tipo de contrato deve ser CLT ou ESTAGIO."),

      // No estágio, é o valor da bolsa
      salario: z
        .number("Informe o salário em número.")
        .positive("O salário deve ser maior que zero.")
        .max(99999999.99, "Salário acima do limite.")
        .multipleOf(0.01, "O salário deve ter no máximo 2 casas decimais."),

      dataFim: data("a data de término")
        .nullish()
        .transform((valor) => valor ?? null),

      cargoId: z
        .number("Informe o cargo.")
        .int("Cargo inválido.")
        .positive("Cargo inválido.")
        .max(2147483647, "Cargo inválido."),
    },
    "Envie os dados do colaborador.",
  )
  // Regras que dependem de mais de um campo
  .refine((c) => c.tipoContrato !== "ESTAGIO" || c.dataFim !== null, "O estágio precisa de data de término.")
  // No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
  .refine((c) => c.dataFim === null || c.dataFim > c.dataAdmissao, "A data de término deve ser posterior à admissão.");

// Corpo do PATCH que ativa ou desativa
export const StatusSchema = z.object(
  { ativo: z.boolean("Informe ativo como true ou false.") },
  "Envie o campo ativo.",
);

// Corpo da importação. Cada colaborador é validado à parte, pelo ColaboradorSchema,
// para a resposta juntar os erros de todos
export const ImportacaoSchema = z.object(
  {
    confirmar: z.boolean("Informe confirmar como true ou false."),
    colaboradores: z
      .array(z.unknown(), "Envie a lista de colaboradores.")
      .min(1, "Envie ao menos um colaborador.")
      .max(200, "Importe no máximo 200 colaboradores por vez."),
  },
  "Envie os campos confirmar e colaboradores.",
);

// Filtros da listagem. Vêm da URL, então tudo chega como texto
export const FiltroSchema = z.object({
  nome: z
    .string("Filtro de nome inválido.")
    .trim()
    .max(100, "Filtro de nome muito longo.")
    .refine(semCaractereNulo, "Filtro de nome inválido.")
    .optional(),
  ativo: z
    .enum(["true", "false"], "O filtro ativo deve ser true ou false.")
    .transform((valor) => valor === "true")
    .optional(),
  ...PaginacaoSchema.shape,
});

export type ColaboradorInput = z.infer<typeof ColaboradorSchema>;
export type FiltroColaborador = z.infer<typeof FiltroSchema>;
