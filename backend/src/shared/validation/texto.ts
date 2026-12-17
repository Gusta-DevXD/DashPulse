// Checagens de texto usadas por mais de um módulo

// O Postgres não grava o caractere nulo em texto: sem esta checagem vira erro 500
export const semCaractereNulo = (texto: string) => !texto.includes("\u0000");

// Pelo menos um caractere que apareça na tela: não basta espaço, controle
// ou caractere invisível (como o U+200B)
export const TEM_CARACTERE_VISIVEL = /[^\s\p{C}\p{Default_Ignorable_Code_Point}]/u;
