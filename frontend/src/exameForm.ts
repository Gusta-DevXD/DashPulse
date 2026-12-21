import type { DadosExame, Exame, TipoExame } from './api/exames'

// O que está no formulário. As datas vêm do <input type="date">, já em AAAA-MM-DD
export type CamposExame = { colaboradorId: string; tipo: string; dataRealizacao: string; dataVencimento: string; observacao: string }
export type ErrosExame = Partial<Record<keyof CamposExame, string>>

export const EXAME_VAZIO: CamposExame = { colaboradorId: '', tipo: '', dataRealizacao: '', dataVencimento: '', observacao: '' }

export const camposDe = (exame: Exame): CamposExame => ({
  colaboradorId: String(exame.colaboradorId),
  tipo: exame.tipo,
  dataRealizacao: exame.dataRealizacao ?? '',
  dataVencimento: exame.dataVencimento ?? '',
  observacao: exame.observacao ?? '',
})

// Mesmas regras da API. "hoje" vem de fora para o teste não depender do relógio.
// "dados" só serve quando "erros" está vazio
export function validarExame(campos: CamposExame, hoje: string): { erros: ErrosExame; dados: DadosExame } {
  const erros: ErrosExame = {}
  const observacao = campos.observacao.trim()

  if (!campos.colaboradorId) erros.colaboradorId = 'Escolha o colaborador.'
  if (!campos.tipo) erros.tipo = 'Escolha o tipo do exame.'
  // No formato AAAA-MM-DD, comparar o texto é o mesmo que comparar as datas
  if (campos.dataRealizacao > hoje) erros.dataRealizacao = 'A data de realização não pode estar no futuro.'
  if (campos.dataRealizacao && campos.dataVencimento && campos.dataVencimento <= campos.dataRealizacao) {
    erros.dataVencimento = 'O vencimento deve ser posterior à realização.'
  }
  if (observacao.length > 500) erros.observacao = 'A observação deve ter no máximo 500 caracteres.'

  return {
    erros,
    dados: {
      colaboradorId: Number(campos.colaboradorId),
      tipo: campos.tipo as TipoExame,
      dataRealizacao: campos.dataRealizacao || null,
      dataVencimento: campos.dataVencimento || null,
      observacao: observacao || null,
    },
  }
}
