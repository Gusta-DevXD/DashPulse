import type { Cargo } from './api/cargos'
import type { DadosColaborador, Importacao } from './api/colaboradores'
import { validarColaborador, type CamposColaborador } from './colaboradorForm'

// "linha" é o número que aparece na planilha, para a pessoa achar o erro
export type Pessoa = { linha: number; dados: DadosColaborador }
export type Problema = { linha: number; mensagem: string }
export type Leitura = { pessoas: Pessoa[]; problemas: Problema[]; ignoradas: string[] }

const OBRIGATORIAS = ['nome', 'cpf', 'cargo', 'contrato', 'salario', 'admissao']
const COLUNAS = [...OBRIGATORIAS, 'email', 'telefone', 'termino']
const MAXIMO = 200 // o mesmo limite da API

// O Excel no Brasil salva o CSV em Windows-1252, e o Google Sheets em UTF-8.
// Um texto com acentos em Windows-1252 não é um UTF-8 válido, então o erro decide
export function decodificar(arquivo: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(arquivo)
  } catch {
    return new TextDecoder('windows-1252').decode(arquivo)
  }
}

// Separa o CSV em linhas e campos. Entre aspas, o separador e a quebra de linha
// fazem parte do campo, e "" é uma aspa. null: faltou fechar as aspas
export function separar(texto: string): string[][] | null {
  const separador = texto.split(/\r?\n/, 1)[0].includes(';') ? ';' : ','
  const linhas: string[][] = [[]]
  let campo = ''
  let entreAspas = false

  for (let i = 0; i < texto.length; i++) {
    const letra = texto[i]
    if (entreAspas) {
      if (letra !== '"') campo += letra
      else if (texto[i + 1] === '"') campo += texto[++i]
      else entreAspas = false
    } else if (letra === '"' && campo === '') entreAspas = true
    else if (letra === separador || letra === '\n') {
      linhas.at(-1)!.push(campo)
      campo = ''
      if (letra === '\n') linhas.push([])
    } else if (letra !== '\r') campo += letra
  }
  linhas.at(-1)!.push(campo)
  return entreAspas ? null : linhas
}

// "Admissão" e "E-mail" viram "admissao" e "email"
const simplificar = (texto: string) =>
  texto.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()

// Aceita 01/03/2026 e 2026-03-01. null: não é uma data que existe
function lerData(texto: string): string | null {
  const [, dia, mes, ano] = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto) ?? []
  const iso = ano ? `${ano}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}` : texto
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  // O Date passa 31/02 para março: se o dia mudou, a data não existe
  const data = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(iso) ? iso : null
}

// Acha o cargo pelo nome. A API diferencia maiúsculas, então "Analista" e
// "analista" podem existir juntos: nesse caso, só vale o nome exato
function acharCargo(nome: string, cargos: Pick<Cargo, 'id' | 'nome'>[]): { id: number } | { erro: string } {
  if (!nome) return { erro: 'Informe o cargo.' }
  const iguais = cargos.filter((c) => c.nome.toLowerCase() === nome.toLowerCase())
  const cargo = iguais.find((c) => c.nome === nome) ?? (iguais.length === 1 ? iguais[0] : undefined)
  if (cargo) return { id: cargo.id }
  return {
    erro: iguais.length
      ? `Há mais de um cargo parecido com "${nome}". Use o nome exato.`
      : `O cargo "${nome}" não está cadastrado.`,
  }
}

const CONTRATOS: Record<string, CamposColaborador['tipoContrato']> = { clt: 'CLT', estagio: 'ESTAGIO' }

// Converte a planilha para o formato da API, juntando os erros de todas as linhas.
// Os campos passam pela mesma validação do formulário
export function lerPlanilha(texto: string, cargos: Pick<Cargo, 'id' | 'nome'>[]): Leitura {
  const recusar = (mensagem: string): Leitura => ({ pessoas: [], problemas: [{ linha: 1, mensagem }], ignoradas: [] })

  const linhas = separar(texto)
  if (!linhas) return recusar('Há um campo com aspas que não foram fechadas.')

  const titulos = linhas[0].map(simplificar)
  const faltam = OBRIGATORIAS.filter((coluna) => !titulos.includes(coluna))
  if (faltam.length) return recusar(`Faltam colunas na primeira linha: ${faltam.join(', ')}.`)
  const repetida = COLUNAS.find((coluna) => titulos.indexOf(coluna) !== titulos.lastIndexOf(coluna))
  if (repetida) return recusar(`A coluna ${repetida} aparece mais de uma vez.`)

  const ignoradas = linhas[0].filter((titulo, i) => titulo.trim() && !COLUNAS.includes(titulos[i]))
  const pessoas: Pessoa[] = []
  const problemas: Problema[] = []

  linhas.slice(1).forEach((campos, i) => {
    if (campos.every((campo) => !campo.trim())) return // linha em branco
    const linha = i + 2
    const valor = (coluna: string) => campos[titulos.indexOf(coluna)]?.trim() ?? ''

    const cargo = acharCargo(valor('cargo'), cargos)
    const contrato = CONTRATOS[simplificar(valor('contrato'))]
    const admissao = lerData(valor('admissao'))
    const termino = lerData(valor('termino'))

    const { erros, dados } = validarColaborador({
      nome: valor('nome'),
      // O Excel apaga os zeros do começo. Se não era isso, a API recusa pelos dígitos
      cpf: valor('cpf').replace(/^\d{8,10}$/, (cpf) => cpf.padStart(11, '0')),
      email: valor('email'),
      telefone: valor('telefone'),
      cargoId: 'id' in cargo ? String(cargo.id) : '',
      tipoContrato: contrato ?? 'CLT',
      salario: valor('salario'),
      dataAdmissao: admissao ?? '',
      dataFim: termino ?? '',
    })

    // Mensagens próprias da planilha, no lugar das do formulário
    if ('erro' in cargo) erros.cargoId = cargo.erro
    if (!contrato) erros.tipoContrato = 'O contrato deve ser CLT ou Estágio.'
    if (valor('admissao') && !admissao) erros.dataAdmissao = 'Data de admissão inválida. Use DD/MM/AAAA.'
    if (valor('termino') && !termino) erros.dataFim = 'Data de término inválida. Use DD/MM/AAAA.'

    const mensagens = Object.values(erros)
    if (mensagens.length) problemas.push(...mensagens.map((mensagem) => ({ linha, mensagem })))
    else pessoas.push({ linha, dados })
  })

  if (!pessoas.length && !problemas.length) return recusar('A planilha não tem nenhum colaborador.')
  if (pessoas.length > MAXIMO) return recusar(`Importe no máximo ${MAXIMO} colaboradores por vez.`)
  return { pessoas, problemas, ignoradas }
}

// Soma os erros da API aos da leitura, na ordem da planilha. A API devolve a posição
// na lista enviada, e aqui ela volta a ser o número da linha
export function juntarProblemas(leitura: Leitura, erros: Importacao['erros']): Problema[] {
  const daApi = erros.map(({ indice, mensagem }) => ({ linha: leitura.pessoas[indice].linha, mensagem }))
  return [...leitura.problemas, ...daApi].sort((a, b) => a.linha - b.linha)
}
