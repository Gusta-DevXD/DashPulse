import { expect, test } from 'vitest'
import { camposDe, COLABORADOR_VAZIO, validarColaborador, type CamposColaborador } from '../src/colaboradorForm'

const preenchido: CamposColaborador = {
  ...COLABORADOR_VAZIO,
  nome: ' Ana Souza ',
  cpf: '529.982.247-25',
  cargoId: '3',
  salario: '3.500,50',
  dataAdmissao: '2026-03-02',
}

test('converte o que foi digitado para o formato da API', () => {
  const { erros, dados } = validarColaborador(preenchido)
  expect(erros).toEqual({})
  expect(dados).toMatchObject({ nome: 'Ana Souza', cargoId: 3, salario: 3500.5, dataFim: null })
})

test('aponta os campos obrigatórios na ordem da tela', () => {
  expect(Object.keys(validarColaborador(COLABORADOR_VAZIO).erros)).toEqual(['nome', 'cpf', 'cargoId', 'salario', 'dataAdmissao'])
})

test('o estágio pede término, sempre depois da admissão', () => {
  expect(validarColaborador({ ...preenchido, tipoContrato: 'ESTAGIO' }).erros.dataFim).toBeDefined()
  expect(validarColaborador({ ...preenchido, dataFim: '2026-03-02' }).erros.dataFim).toBeDefined()
  expect(validarColaborador({ ...preenchido, tipoContrato: 'ESTAGIO', dataFim: '2027-03-01' }).erros).toEqual({})
})

test('na edição, o CPF volta pontuado e o salário com vírgula', () => {
  const campos = camposDe({
    id: 1,
    nome: 'Ana',
    cpf: '52998224725',
    email: null,
    telefone: null,
    salario: '1200.00',
    dataAdmissao: '2026-03-02',
    dataFim: null,
    tipoContrato: 'CLT',
    ativo: true,
    cargoId: 3,
  })
  expect(campos).toMatchObject({ cpf: '529.982.247-25', salario: '1200,00', email: '', dataFim: '', cargoId: '3' })
})
