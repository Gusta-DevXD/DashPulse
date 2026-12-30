import type { DiaEspelho } from './api/horas'

// O que explica um dia sem carga
const SEM_CARGA: Record<NonNullable<DiaEspelho['semCarga']>, string> = {
  FERIADO: 'Feriado',
  AUSENCIA: 'Férias ou afastamento',
  ABONO: 'Falta justificada',
  ANTES_ADMISSAO: 'Antes da admissão',
  FUTURO: '',
}

// A observação do dia, igual na tela e na planilha. Marcação ímpar: o dia não fecha, então o texto avisa
export const observacaoDoDia = (d: DiaEspelho) =>
  [d.semCarga ? SEM_CARGA[d.semCarga] : '', d.incompleto ? 'Marcação incompleta' : ''].filter(Boolean).join('. ')
