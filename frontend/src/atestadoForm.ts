import { formatoDe, TAMANHO_MAXIMO, validarArquivo } from './anexoForm'
import { reduzirFoto } from './fotos'
import { diasDoPedido } from './solicitacaoForm'

// As datas vêm do <input type="date">, já em AAAA-MM-DD
export type CamposAtestado = { inicio: string; fim: string }
export type ErrosAtestado = Partial<Record<keyof CamposAtestado | 'arquivo', string>>

// Iguais aos da API: pegam erro de digitação
const MAXIMO_DE_ATRASO = 90
const MAXIMO_DE_DIAS = 180

const ehFoto = (nome: string) => formatoDe(nome)?.startsWith('image/') ?? false

// Mesmas regras da API, salvo as que dependem do cadastro: admissão e outro atestado nas datas
export function validarAtestado(
  { inicio, fim }: CamposAtestado, arquivo: { name: string; size: number } | undefined, hoje: string,
): ErrosAtestado {
  const erros: ErrosAtestado = {}

  if (!inicio) erros.inicio = 'Informe o primeiro dia do atestado.'
  else if (inicio > hoje) erros.inicio = 'O atestado não pode começar depois de hoje.'
  // A conta inclui o dia de hoje, por isso o + 1
  else if (diasDoPedido({ inicio, fim: hoje })! > MAXIMO_DE_ATRASO + 1) {
    erros.inicio = `O atestado começou há mais de ${MAXIMO_DE_ATRASO} dias. Fale com o RH.`
  }

  if (!fim) erros.fim = 'Informe o último dia do atestado.'
  else if (inicio && fim < inicio) erros.fim = 'O último dia não pode ser antes do primeiro.'
  else if (inicio && diasDoPedido({ inicio, fim })! > MAXIMO_DE_DIAS) {
    erros.fim = `O atestado pode ter até ${MAXIMO_DE_DIAS} dias. Fale com o RH.`
  }

  // A foto ainda vai ser reduzida, então o tamanho dela não importa aqui
  const problema = validarArquivo(arquivo, arquivo && ehFoto(arquivo.name) ? Infinity : TAMANHO_MAXIMO)
  if (problema) erros.arquivo = problema
  return erros
}

// O arquivo como vai para a API. Se a foto não puder ser reduzida, vai a original, se couber.
// null: não coube
export async function prepararArquivo(arquivo: File): Promise<File | null> {
  const pronto = (ehFoto(arquivo.name) && (await reduzirFoto(arquivo))) || arquivo
  return pronto.size > TAMANHO_MAXIMO ? null : pronto
}
