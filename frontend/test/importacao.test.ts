/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { decodificar, juntarProblemas, lerPlanilha, separar } from '../src/importacao'

const CARGOS = [
  { id: 1, nome: 'Analista' },
  { id: 2, nome: 'Técnico' },
]
const TITULOS = 'nome;cpf;email;telefone;cargo;contrato;salario;admissao;termino'
const ANA = 'Ana Souza;529.982.247-25;ana@empresa.com;;Analista;CLT;3.500,50;02/03/2026;'
const ler = (...linhas: string[]) => lerPlanilha([TITULOS, ...linhas].join('\r\n'), CARGOS)
const mensagens = (...linhas: string[]) => ler(...linhas).problemas.map((p) => `${p.linha}: ${p.mensagem}`)

test('converte a planilha para o formato da API', () => {
  expect(ler(ANA, 'Bia;11144477735;;;técnico;Estágio;1200;2026-03-02;01/03/2027')).toEqual({
    problemas: [],
    ignoradas: [],
    pessoas: [
      {
        linha: 2,
        dados: {
          nome: 'Ana Souza', cpf: '529.982.247-25', email: 'ana@empresa.com', telefone: '', cargoId: 1,
          tipoContrato: 'CLT', salario: 3500.5, dataAdmissao: '2026-03-02', dataFim: null,
        },
      },
      {
        linha: 3,
        dados: {
          nome: 'Bia', cpf: '11144477735', email: '', telefone: '', cargoId: 2,
          tipoContrato: 'ESTAGIO', salario: 1200, dataAdmissao: '2026-03-02', dataFim: '2027-03-01',
        },
      },
    ],
  })
})

test('lê vírgula, aspas e quebra de linha dentro do campo', () => {
  expect(separar('a,b\n"1,5","diz ""oi""\nfim"\n')).toEqual([['a', 'b'], ['1,5', 'diz "oi"\nfim'], ['']])
  expect(separar('a\n"sem fim')).toBeNull()

  const google = 'Nome,CPF,Cargo,Contrato,Salário,Admissão\nAna,52998224725,Analista,CLT,"3.500,00",02/03/2026\n'
  expect(lerPlanilha(google, CARGOS).pessoas[0].dados.salario).toBe(3500)
})

test('acentos em UTF-8, com ou sem BOM, e em Windows-1252', () => {
  const bytes = (...b: number[]) => new Uint8Array(b).buffer
  expect(decodificar(bytes(0x4a, 0x6f, 0xc3, 0xa3, 0x6f))).toBe('João')
  expect(decodificar(bytes(0xef, 0xbb, 0xbf, 0x4a, 0x6f, 0xc3, 0xa3, 0x6f))).toBe('João')
  expect(decodificar(bytes(0x4a, 0x6f, 0xe3, 0x6f))).toBe('João')
})

test('devolve os zeros que o Excel apaga do CPF', () => {
  expect(ler(ANA.replace('529.982.247-25', '1234567890')).pessoas[0].dados.cpf).toBe('01234567890')
  expect(mensagens(ANA.replace('529.982.247-25', '5,29982E+10'))).toEqual(['2: Informe os 11 números do CPF.'])
})

test('junta os erros de todas as linhas, com o número da planilha', () => {
  expect(
    mensagens(
      ';;;;;;;;', // linha em branco não conta como pessoa, mas conta na numeração
      ANA.replace('Analista', 'Diretor').replace('02/03/2026', '31/02/2026'),
      ANA.replace('CLT', 'PJ').replace('3.500,50', '35.00'),
      ANA.replace('CLT', 'Estágio'),
    ).sort(),
  ).toEqual([
    '3: Data de admissão inválida. Use DD/MM/AAAA.',
    '3: O cargo "Diretor" não está cadastrado.',
    '4: Informe um valor maior que zero, como 3.500,00.',
    '4: O contrato deve ser CLT ou Estágio.',
    '5: O estágio precisa de data de término.',
  ])
})

test('junta os erros da API na linha certa, mesmo com linhas puladas', () => {
  // A linha 2 está em branco e a 3 tem erro: a lista enviada começa na linha 4
  const leitura = ler(';;;;;;;;', ANA.replace('CLT', 'PJ'), ANA, ANA)
  const juntos = juntarProblemas(leitura, [{ indice: 1, mensagem: 'CPF repetido.' }, { indice: 0, mensagem: 'CPF inválido.' }])
  expect(juntos.map((p) => `${p.linha}: ${p.mensagem}`)).toEqual([
    '3: O contrato deve ser CLT ou Estágio.',
    '4: CPF inválido.',
    '5: CPF repetido.',
  ])
})

test('com nomes de cargo parecidos, só aceita o exato', () => {
  const cargos = [...CARGOS, { id: 3, nome: 'ANALISTA' }]
  const cargoDe = (nome: string) => lerPlanilha(`${TITULOS}\n${ANA.replace('Analista', nome)}`, cargos)
  expect(cargoDe('ANALISTA').pessoas[0].dados.cargoId).toBe(3)
  expect(cargoDe('analista').problemas[0].mensagem).toContain('mais de um cargo')
})

test('recusa colunas faltando ou repetidas, planilha vazia e grande demais, e avisa as ignoradas', () => {
  const problema = (texto: string) => lerPlanilha(texto, CARGOS).problemas[0].mensagem
  expect(problema('nome;cpf;contrato\nAna;1;CLT')).toBe('Faltam colunas na primeira linha: cargo, salario, admissao.')
  expect(problema(`${TITULOS};CPF\n${ANA};1`)).toBe('A coluna cpf aparece mais de uma vez.')
  expect(problema(`${TITULOS}\n;;;`)).toBe('A planilha não tem nenhum colaborador.')
  expect(ler(...Array(201).fill(ANA)).problemas[0].mensagem).toContain('no máximo 200')
  expect(lerPlanilha(`${TITULOS};Endereço\n${ANA};Rua A`, CARGOS).ignoradas).toEqual(['Endereço'])
})

test('o modelo tem as colunas certas, e a linha de exemplo tem um CPF que a API recusa', () => {
  const arquivo = readFileSync('public/modelo-colaboradores.csv')
  const { pessoas, problemas, ignoradas } = lerPlanilha(decodificar(new Uint8Array(arquivo).buffer), CARGOS)
  expect({ problemas, ignoradas }).toEqual({ problemas: [], ignoradas: [] })
  expect(pessoas.map((p) => p.dados.cpf)).toEqual(['000.000.000-00'])
})
