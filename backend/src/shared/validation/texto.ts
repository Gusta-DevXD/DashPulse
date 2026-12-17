// Checagens de texto usadas por mais de um módulo

// O Postgres não grava o caractere nulo em texto: sem esta checagem vira erro 500
export const semCaractereNulo = (texto: string) => !texto.includes("\u0000");

// Pelo menos um caractere que apareça na tela: não basta espaço, controle
// ou caractere invisível (como o U+200B)
// Caracteres de controle e os que invertem a direção do texto (ex.: U+202E),
// usados para disfarçar um nome na tela ou no log
const CONTROLE = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/u;
export const semCaractereDeControle = (texto: string) => !CONTROLE.test(texto);

// Para textos longos: quebra de linha e tabulação continuam valendo
export const semControleExcetoQuebra = (texto: string) => semCaractereDeControle(texto.replace(/[\t\r\n]/g, ""));

export const TEM_CARACTERE_VISIVEL = /[^\s\p{C}\p{Default_Ignorable_Code_Point}]/u;
