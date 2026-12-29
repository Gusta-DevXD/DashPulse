// Fica só com os números, até 6: aceita "123 456", como alguns programas de e-mail copiam
export const limparCodigo = (texto: string) => texto.replace(/\D/g, '').slice(0, 6)

// Mesma regra da API, para avisar antes de gastar uma das tentativas
export function validarCodigo(codigo: string): string | undefined {
  if (!codigo) return 'Informe o código.'
  if (codigo.length < 6) return 'O código tem 6 números.'
  return undefined
}
