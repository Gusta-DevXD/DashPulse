// Trabalhos que continuam depois da resposta (ex: o envio de um e-mail). Ficam
// anotados para o desligamento esperar por eles, em vez de cortar no meio
const pendentes = new Set<Promise<unknown>>();

// Em hospedagem serverless (Vercel), a função pode ser congelada logo após a resposta.
// O waitUntil da plataforma a mantém viva até a tarefa terminar
type Espera = (tarefa: Promise<unknown>) => void;
let esperaExterna: Espera | undefined;

export function definirEsperaExterna(espera: Espera | undefined): void {
  esperaExterna = espera;
}

// A tarefa já deve tratar o próprio erro
export function emSegundoPlano(tarefa: Promise<unknown>): void {
  pendentes.add(tarefa);
  void tarefa.finally(() => pendentes.delete(tarefa));
  esperaExterna?.(tarefa);
}

export async function aguardarTarefas(): Promise<void> {
  await Promise.allSettled(pendentes);
}
