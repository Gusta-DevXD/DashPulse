# Segundo fator no login

Depois da senha, o login pede um código de 6 números enviado por e-mail (RF45). Quem descobrir só a senha de alguém não entra. O porquê de cada escolha está na [especificação](superpowers/specs/2026-12-28-segundo-fator-design.md).

> **Status:** implementado. Migração `20261228T1913_segundo_fator`, que cria as tabelas `CodigoLogin` e `AparelhoLembrado` e a coluna `Usuario.pedirCodigo`.

## Quem usa

| Perfil | Código |
|---|---|
| `ADMIN`, `RH`, `FINANCEIRO` | Sempre pedido: são os perfis que veem CPF, contatos e salário |
| `GESTOR`, `FUNCIONARIO` | Opcional. Cada pessoa liga ou desliga em **Minha conta > Senha e segurança**, com a senha atual |

## Como funciona

```text
e-mail e senha ──> conta sem código ou aparelho lembrado ──> sessão aberta
               ──> código enviado por e-mail ──> código certo ──> sessão aberta
```

1. Com a senha certa, a API envia o código e devolve um **desafio**, que identifica aquele login. Ainda não há sessão: nem cookie, nem token de acesso.
2. A tela envia o desafio e o código. Só então a sessão é aberta.
3. Se a pessoa marcar **Lembrar deste aparelho por 30 dias**, os próximos logins naquele navegador pedem só a senha.

## Rotas

| Rota | Quem | Respostas |
|---|---|---|
| `POST /api/auth/login` `{ email, senha }` | pública | 200 com a sessão ou com `{ etapa: "CODIGO", desafio, enviado }`; 400, 401, 429 |
| `POST /api/auth/login/codigo` `{ desafio, codigo, lembrar }` | quem tem o desafio | 200 com a sessão; 400, 401, 429 |
| `POST /api/auth/login/reenviar` `{ desafio }` | quem tem o desafio | 200 com `{ enviado }`; 400, 401, 429 |
| `GET /api/auth/segundo-fator` | qualquer logado | 200 com `{ obrigatorio, ativo }`; 401 |
| `PUT /api/auth/segundo-fator` `{ ativo, senhaAtual }` | qualquer logado | 200; 400, 401, 409, 429 |

`enviado: false` significa que o e-mail falhou: o login continua aberto e a pessoa pode pedir outro código. O `lembrar` é opcional e vale `false`.

```bash
# 1. A senha certa devolve o desafio. Sem SMTP, o código sai no terminal da API
curl -X POST http://localhost:3333/api/auth/login \
  -H "Content-Type: application/json" -d '{"email":"admin@empresa.com","senha":"123456"}'

# 2. O código abre a sessão
curl -X POST http://localhost:3333/api/auth/login/codigo \
  -H "Content-Type: application/json" -d '{"desafio":"<desafio>","codigo":"012345"}'
```

| Situação | Resposta |
|---|---|
| Código errado: dá para tentar de novo | `400 CODIGO_INCORRETO` |
| Código vencido, já usado ou no quinto erro: é preciso recomeçar pela senha | `401 CODIGO_ENCERRADO` |
| Limite de erros ou de envios da conta | `429 MUITOS_CODIGOS` |
| Senha atual errada ao ligar ou desligar | `400 SENHA_ATUAL_INCORRETA` |
| Perfil obrigatório tentando desligar | `409 CODIGO_OBRIGATORIO` |

## Regras do código

- Vale 10 minutos e uma vez só. O quinto erro encerra aquele login.
- Por conta, no máximo 5 envios em 15 minutos, 20 envios em 24 horas e 20 erros em 24 horas, contando os reenvios. Criar outra senha recomeça a contagem.
- Reenviar troca o código, e o anterior deixa de valer. Os erros já feitos continuam contando.
- Mudar a senha, o e-mail ou o perfil, sair ou desativar o usuário também encerra os logins que esperam o código.
- O banco guarda só o hash do desafio e um HMAC do código, feito com o `JWT_SECRET`.

As regras ficam em `backend/src/shared/regras/segundo-fator.ts`, e os perfis obrigatórios, em `acesso.ts`.

## Aparelho lembrado

- Dura 30 dias fixos, sem renovar a cada uso. São até 5 por pessoa; o sexto substitui o mais antigo.
- Fica num cookie por usuário (`HttpOnly; Secure; SameSite=Strict`), e o banco guarda só o hash.
- **Sair não esquece o aparelho.** O que esquece todos: criar ou trocar a senha, mudar o e-mail ou o perfil, desativar o usuário e uma sessão encerrada por segurança.
- Aparelho perdido ou roubado: troque a senha.

## Quando o código não chega

1. Confira o spam e use **Reenviar código**.
2. Se a pessoa perdeu o acesso ao e-mail, um ADMIN corrige o endereço em **Usuários**.
3. Se o envio está fora do ar, um ADMIN pode receber o código pelo terminal do servidor. Ele entra com e-mail e senha no site, para abrir o login, e roda:

```bash
npm run admin:codigo -- pessoa@empresa.com                             # em backend/
docker exec dashpulse npm run -s admin:codigo:dist -- pessoa@empresa.com   # em produção
```

O comando mostra um código novo para esse login. Só atende ADMIN ativo e precisa do mesmo banco e do mesmo `JWT_SECRET` da API.

## Ao publicar

1. Confira se cada conta ADMIN, RH e FINANCEIRO tem um e-mail que recebe mensagens. Sem ele, a pessoa não entra.
2. Aplique a migração **antes** do código novo, que já lê a coluna `pedirCodigo`.
3. Depois, encerre as sessões antigas desses perfis. Sem isso, elas seguem abertas por até 30 dias sem passar pelo código:

```sql
UPDATE "Usuario" SET "versaoSessao" = "versaoSessao" + 1 WHERE perfil IN ('ADMIN', 'RH', 'FINANCEIRO');
```

## Auditoria

- `ENVIAR_CODIGO`: a cada envio, com o IP. Pelo terminal, com `origem: "terminal"`.
- `LOGIN_FALHOU`, com o motivo `CODIGO`: aparece como "código errado" no histórico de acessos.
- `LOGIN`: só depois da segunda etapa, dizendo se foi por código ou por aparelho lembrado.
- `ATIVAR_SEGUNDO_FATOR` e `DESATIVAR_SEGUNDO_FATOR`.

O código nunca é gravado.

## Limitações

- **Não protege contra e-mail invadido:** o "Esqueci a senha" usa a mesma caixa. Um aplicativo autenticador resolveria, e o login em duas etapas permite acrescentar um depois.
- O login desses perfis depende do envio de e-mail.
- Não há lista de aparelhos lembrados nem como esquecer um só.
