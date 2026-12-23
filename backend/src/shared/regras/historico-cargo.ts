import type { Cargo } from "../../modules/cargo/interfaces/cargo.interfaces.js";

// Campos comparados, na ordem em que aparecem na tela
const CAMPOS = ["nome", "descricao", "salarioReferencia", "cargaHorariaSemanal"] as const;

export interface Mudanca {
  campo: (typeof CAMPOS)[number];
  de: string | number | null;
  para: string | number | null;
}

// Uma linha da auditoria do cargo, como o repository entrega
export interface RegistroCargo {
  acao: "CRIAR" | "EDITAR";
  quando: Date;
  autor: string; // e-mail de quem fez
  anterior: Cargo | null; // como o cargo estava antes da edição
}

export interface EntradaHistorico {
  quando: Date;
  autor: string;
  acao: "CRIAR" | "EDITAR";
  mudancas: Mudanca[] | null; // null: não dá para saber o que mudou
}

const diferencas = (de: Cargo, para: Cargo): Mudanca[] =>
  CAMPOS.filter((campo) => de[campo] !== para[campo]).map((campo) => ({ campo, de: de[campo], para: para[campo] }));

// A auditoria só guarda o "antes": o "depois" de cada edição é o "antes" da seguinte,
// e o da mais recente é o cargo atual. Por isso a leitura vai de trás para a frente.
// Os registros chegam do mais antigo para o mais novo e saem na ordem inversa
export function montarHistorico(atual: Cargo, registros: RegistroCargo[]): EntradaHistorico[] {
  const historico: EntradaHistorico[] = [];
  let depois: Cargo | null = atual;

  for (const { acao, quando, autor, anterior } of [...registros].reverse()) {
    if (acao === "CRIAR") {
      historico.push({ quando, autor, acao, mudancas: [] });
      continue;
    }
    const mudancas = anterior && depois ? diferencas(anterior, depois) : null;
    depois = anterior;
    // Salvar sem mudar nada também é auditado, mas não interessa aqui
    if (mudancas?.length === 0) continue;
    historico.push({ quando, autor, acao, mudancas });
  }
  return historico;
}
