// Trabalhos que continuam depois da resposta (ex: o envio de um e-mail). Ficam
// anotados para o desligamento esperar por eles, em vez de cortar no meio
const pendentes = new Set<Promise<unknown>>();

// A tarefa já deve tratar o próprio erro
export function emSegundoPlano(tarefa: Promise<unknown>): void {
  pendentes.add(tarefa);
  void tarefa.finally(() => pendentes.delete(tarefa));
}

export async function aguardarTarefas(): Promise<void> {
  await Promise.allSettled(pendentes);
}
