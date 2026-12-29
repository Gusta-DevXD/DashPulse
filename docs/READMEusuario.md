# Usuários e senhas

Gestão de usuários (RF04), histórico de acessos (RF06) e senhas. Não existe senha provisória: cada pessoa cria a própria por um link.

## Primeiro administrador

No terminal do servidor, dentro de `backend/`:

```bash
npm run admin:criar -- pessoa@empresa.com
```

O comando imprime o link para criar a senha, sem precisar de SMTP. Já o login pede um código por e-mail: se o envio não funcionar, use o `admin:codigo` ([READMEsegundofator.md](READMEsegundofator.md)).

| Situação do e-mail | O que o comando faz |
|---|---|
| Não existe | Cria o `ADMIN` e imprime o link (48 horas) |
| É de um `ADMIN` | Imprime um link novo (1 hora se ele já tinha senha). Se estava desativado, reativa |
| É de outro perfil | Recusa: o perfil se muda pelo sistema |

Serve também para recuperar o acesso quando nenhum administrador consegue entrar. Precisa das mesmas variáveis de ambiente da API e do `tsx`, que é uma dependência de desenvolvimento.

## Link de senha

Convite, redefinição e primeiro administrador usam o mesmo mecanismo.

- Endereço: `APP_URL/definir-senha#token=...`. O endereço vem da configuração, nunca do cabeçalho `Host`, e o que vem depois do `#` não vai para o servidor.
- O banco guarda só o hash do token (`TokenSenha`).
- Vale uma vez. Um link novo invalida o anterior.
- Validade: 48 horas para quem ainda não tem senha, 1 hora para quem já tem, também no "esqueci a senha".
- Definir a senha encerra todas as sessões do usuário e esquece os aparelhos lembrados.

## Regras da senha

De 8 caracteres a 72 bytes (limite do bcrypt). Senhas fáceis de adivinhar são recusadas (`shared/regras/senha-comum.ts`): palavras muito usadas com número ou símbolo, só números, sequências do teclado e repetições. O login continua aceitando 6, por causa das contas antigas.

## Rotas de senha

| Rota | Acesso | Resposta |
|---|---|---|
| `POST /api/auth/esqueci-senha` `{ email }` | Pública | 200 sempre igual, exista o e-mail ou não. Usuário desativado não recebe |
| `POST /api/auth/definir-senha` `{ token, novaSenha }` | Pública, pelo link | 204; 400 para link inválido ou vencido |
| `POST /api/auth/senha` `{ senhaAtual, novaSenha }` | Logado | 200 com sessão nova; as outras caem, e os aparelhos lembrados são esquecidos |

Limites a cada 15 minutos: `esqueci-senha`, 3 pedidos por conta e 10 por IP; `definir-senha`, 10 falhas por IP; `senha`, 5 falhas por usuário.

O `esqueci-senha` também envia no máximo 5 links por conta em 24 horas. Acima disso a resposta continua 200, mas nada é enviado e o link anterior segue valendo; o administrador ainda pode enviar um link pela tela de usuários.

## Rotas de usuários

Todas exigem o perfil `ADMIN`.

| Rota | O que faz |
|---|---|
| `GET /api/usuarios?pagina=1&porPagina=50` | Lista por e-mail |
| `GET /api/usuarios/:id` | Detalhe |
| `POST /api/usuarios` | Cria sem senha e envia o convite |
| `PUT /api/usuarios/:id` | Substitui e-mail, perfil e colaborador ligado |
| `PATCH /api/usuarios/:id/status` `{ ativo }` | Ativa ou desativa |
| `POST /api/usuarios/:id/convite` | Envia um link novo (convite ou redefinição) |
| `GET /api/usuarios/:id/acessos` | Entradas, falhas (senha ou código), saídas e sessões encerradas por segurança |

Corpo de `POST` e `PUT`: `{ "email", "perfil", "colaboradorId" }`. O `colaboradorId` é opcional.

A resposta traz `{ id, email, perfil, ativo, criadoEm, convitePendente, colaborador }`. No `POST`, também `conviteEnviado`: `false` significa que o usuário foi criado, mas o e-mail falhou.

Erros: 400 (dados inválidos ou colaborador inexistente), 401, 403, 404, 409 (e-mail repetido, colaborador já ligado, ação sobre o próprio usuário ou envio para desativado) e 502 (o e-mail não saiu).

## Regras

- Não há exclusão, só desativação.
- Desativar um colaborador também desativa o usuário ligado a ele (`READMEcolaborador.md`).
- O administrador não desativa nem rebaixa a si mesmo, e sempre resta um administrador ativo.
- Mudar e-mail ou perfil encerra as sessões e esquece os aparelhos lembrados; desativar também.
- O e-mail recebe o código do login. Num ADMIN, RH ou FINANCEIRO, um endereço errado impede a pessoa de entrar.
- Mudar o e-mail ou desativar invalida o link pendente.
- Criação, edição, ativação e envio de link vão para a auditoria, sem senha nem token.

## E-mail

Configure o SMTP no `.env` (veja `.env.example`). Sem `SMTP_HOST`, fora de produção, o e-mail sai no terminal da API. Em produção a API não sobe sem SMTP e sem `APP_URL` em `https`.

## Limitações

- A lista de usuários não tem busca nem filtro.
- Se o e-mail do convite falhar, o reenvio é manual.
