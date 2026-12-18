const LOCAIS = ["localhost", "127.0.0.1", "[::1]"];

// Os testes apagam todas as tabelas: só aceitam um banco local terminado em "_teste"
export function urlDeTeste(url: string | undefined): URL {
  if (url && URL.canParse(url)) {
    const alvo = new URL(url);
    // Sem parâmetros na URL: um "?host=" mudaria o servidor
    if (LOCAIS.includes(alvo.hostname) && /^\/\w+_teste$/.test(alvo.pathname) && !alvo.search) return alvo;
  }
  throw new Error('Os testes apagam o banco: DATABASE_URL precisa ser local, sem parâmetros, e o nome terminar em "_teste".');
}
