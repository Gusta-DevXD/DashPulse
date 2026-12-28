// As palavras e sequências mais usadas em senha, no Brasil e fora. Sem acento e em minúsculas.
// Pega o começo de qualquer lista de tentativas; não substitui uma lista de senhas vazadas
const COMUNS = new Set(
  `senha senhas senhasenha minhasenha novasenha senhanova suasenha senhaforte senhasegura password passwd
   pass passe acesso login entrar mudar mudarsenha trocar trocarsenha alterar temporaria provisoria padrao teste testeteste
   testando admin administrador administrator root usuario user master mestre gerente financeiro empresa escritorio
   trabalho sistema dashpulse bemvindo bemvinda welcome segredo secret brasil brazil flamengo corinthians palmeiras
   santos saopaulo vasco gremio cruzeiro internacional botafogo fluminense futebol football baseball deus deusefiel
   jesus jesuscristo familia felicidade amor amorzinho teamo iloveyou princesa princess dragon monkey sunshine
   superman batman pokemon naruto letmein trustno computador internet google facebook instagram whatsapp
   abc abcd abcde abcdef abcdefg abcdefgh qwe qwer qwert qwerty qwertyu qwertyui qwertyuiop asd asdf asdfg asdfgh
   asdfghjk asdfghjkl asdfasdf zxc zxcv zxcvbn zxcvbnm qazwsx qazwsxedc 1q2w3e4r 1q2w3e4r5t q1w2e3r4 1qaz2wsx zaq12wsx`.split(/\s+/),
);

// Símbolos e números usados no lugar de letras: "p@ssw0rd" é "password"
const SIMBOLOS: Record<string, string> = { "@": "a", $: "s" };
const NUMEROS: Record<string, string> = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };
const trocar = (texto: string, mapa: Record<string, string>) => [...texto].map((c) => mapa[c] ?? c).join("");

// Tira o que costuma ser acrescentado nas pontas: "senha@2026!" vira "senha"
const semPontas = (texto: string) => texto.replace(/^[^a-z]+|[^a-z]+$/g, "");

// true: está entre as primeiras que alguém tentaria
export function senhaComum(senha: string): boolean {
  const texto = senha.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  if (/^\d+$/.test(texto)) return true; // data, telefone, CPF
  if (/^(.{1,4})\1+$/.test(texto)) return true; // "aaaaaaaa", "abcabcabc"

  // O símbolo pode ser enfeite ("senha@123") ou letra ("senh@123"): tenta dos dois jeitos
  const bases = [texto, trocar(texto, SIMBOLOS)].map(semPontas);
  return [texto, ...bases, ...bases.map((base) => trocar(base, NUMEROS))].some((base) => COMUNS.has(base));
}
