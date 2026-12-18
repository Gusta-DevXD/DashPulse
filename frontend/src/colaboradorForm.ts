import type { Colaborador, DadosColaborador } from './api/colaboradores'
import { lerDinheiro } from './formato'

// O que está digitado no formulário: tudo texto
export type CamposColaborador = {
  nome: string
  cpf: string
  email: string
  telefone: string
  cargoId: string
  tipoContrato: Colaborador['tipoContrato']
  salario: string
  dataAdmissao: string
  dataFim: string
}
export type ErrosColaborador = Partial<Record<keyof CamposColaborador, string>>

export const COLABORADOR_VAZIO: CamposColaborador = {
  nome: '',
  cpf: '',
  email: '',
  telefone: '',
  cargoId: '',
  tipoContrato: 'CLT',
  salario: '',
  dataAdmissao: '',
  dataFim: '',
}

// A API guarda o CPF só com números
const comPontuacao = (cpf: string) => cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')

export const camposDe = (pessoa: Colaborador): CamposColaborador => ({
  nome: pessoa.nome,
  cpf: comPontuacao(pessoa.cpf ?? ''),
  email: pessoa.email ?? '',
  telefone: pessoa.telefone ?? '',
  cargoId: String(pessoa.cargoId),
  tipoContrato: pessoa.tipoContrato,
  salario: pessoa.salario?.replace('.', ',') ?? '',
  dataAdmissao: pessoa.dataAdmissao,
  dataFim: pessoa.dataFim ?? '',
})

// Avisa os erros comuns antes de enviar. Os dígitos do CPF, o CPF repetido e as
// 30 horas do estágio são conferidos pela API. "dados" só serve sem "erros"
export function validarColaborador(campos: CamposColaborador): { erros: ErrosColaborador; dados: DadosColaborador } {
  const erros: ErrosColaborador = {}
  const nome = campos.nome.trim()
  const cpf = campos.cpf.trim()
  const email = campos.email.trim()
  const telefone = campos.telefone.trim()
  const salario = lerDinheiro(campos.salario)
  const { tipoContrato, dataAdmissao, dataFim } = campos

  // A ordem é a da tela: o foco vai para o primeiro erro
  if (!nome) erros.nome = 'Informe o nome.'
  else if (nome.length > 100) erros.nome = 'O nome deve ter no máximo 100 caracteres.'
  if (!/^(\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(cpf)) erros.cpf = 'Informe os 11 números do CPF.'
  if (email && !/^\S+@\S+\.\S+$/.test(email)) erros.email = 'Digite um e-mail válido, como nome@empresa.com.'
  if (telefone && !(/^[\d ()+-]{1,20}$/.test(telefone) && /\d/.test(telefone)))
    erros.telefone = 'Use só números, espaços e ( ) + -, até 20 caracteres.'
  if (!campos.cargoId) erros.cargoId = 'Escolha o cargo.'
  if (salario === null) erros.salario = 'Informe um valor maior que zero, como 3.500,00.'
  if (!dataAdmissao) erros.dataAdmissao = 'Informe a data de admissão.'
  if (tipoContrato === 'ESTAGIO' && !dataFim) erros.dataFim = 'O estágio precisa de data de término.'
  // No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
  else if (dataFim && dataFim <= dataAdmissao) erros.dataFim = 'O término deve ser depois da admissão.'

  const dados = { nome, cpf, email, telefone, tipoContrato, dataAdmissao, dataFim: dataFim || null }
  return { erros, dados: { ...dados, salario: salario ?? 0, cargoId: Number(campos.cargoId) } }
}
