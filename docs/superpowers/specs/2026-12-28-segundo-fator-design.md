# Segundo fator no login: código por e-mail (RF45)

## Contexto

Só a senha protege as contas que veem CPF, contatos, salário e dados de saúde. O segundo fator entra antes dos dados reais. Desenho aprovado pelo usuário em 28/12/2026.

## Objetivo

Quem descobrir a senha de alguém não entra só com ela: precisa também do código enviado ao e-mail da pessoa.

**Limite conhecido:** não protege se o próprio e-mail for invadido, porque o "esqueci a senha" usa a mesma caixa.

## Caminhos considerados

**De onde vem o código**
- **E-mail (escolhido pelo usuário):** ninguém configura nada nem depende do celular.
- Aplicativo autenticador: protege também contra e-mail invadido, mas exige configurar cada celular e tratar os perdidos. Pode ser acrescentado depois, na mesma etapa do login.
- SMS: tem custo por envio e depende do chip.

**Como o login confere**
- **Duas etapas (escolhido):** a senha certa devolve um desafio, e a sessão só nasce depois do código.
- Tudo num pedido só: a tela guardaria a senha e a reenviaria a cada tentativa.
- Sessão "pendente" até vir o código: quem só tem a senha já receberia uma sessão, e tudo dependeria de o bloqueio nunca falhar.

## Regras

```
e-mail + senha ──> aparelho lembrado, ou código não pedido ──> sessão
              └──> código por e-mail ──> código certo ──> sessão
```

- **Quem:** obrigatório para ADMIN, RH e FINANCEIRO. GESTOR e FUNCIONARIO escolhem em "Minha conta".
- **Código:** 6 dígitos, vale 10 minutos e uma vez só. No 5º erro deixa de valer.
- **Limites por conta:** 20 erros em 24 horas; 5 envios em 15 minutos e 20 em 24 horas. Reenviar troca o código e não zera os erros. Criar outra senha recomeça a contagem.
- **Mudou a conta, o código cai:** troca de senha, de e-mail ou de perfil e desativação mudam a `versaoSessao`, que o código guarda.
- **Falha no envio:** a API espera o envio e responde 200 com `enviado: false`. O login continua aberto, para a pessoa reenviar ou usar o comando do terminal.
- **Auditoria:** envio do código, código errado e forma do login (código ou aparelho). O código nunca é gravado.

## Lembrar deste aparelho

- Caixa desmarcada, para qualquer perfil. Vale 30 dias, sem renovar, em até 5 aparelhos por pessoa. A senha continua sendo pedida.
- "Sair" não esquece o aparelho.
- Trocar ou redefinir a senha, mudar e-mail ou perfil, desativar o usuário e a queda por token reutilizado esquecem todos. Para um aparelho roubado, basta trocar a senha.
- O cookie é `HttpOnly`, `Secure` e `SameSite=Strict`, um por usuário: duas pessoas no mesmo computador não apagam o registro uma da outra.

## Quando o e-mail não chega

- Perdeu o acesso à caixa: um ADMIN corrige o e-mail em Usuários.
- Envio fora do ar: `npm run admin:codigo -- email`, no terminal do servidor, mostra o código do login em andamento. Só para ADMIN.

## Banco

- `CodigoLogin`: usuário, hash do desafio, HMAC do código, `versaoSessao`, tentativas e vencimento. Uma linha por login em andamento.
- `AparelhoLembrado`: usuário, hash do token do cookie e vencimento.
- `Usuario.pedirCodigo`: a escolha de GESTOR e FUNCIONARIO.

O desafio e o token do aparelho são longos e aleatórios, e SHA-256 basta. O código tem só 6 dígitos: o HMAC usa o `JWT_SECRET`, para não ser descoberto a partir do banco.

## API

| Rota | Quem | O que faz |
|---|---|---|
| `POST /api/auth/login` | pública | Abre a sessão, ou envia o código e devolve o desafio |
| `POST /api/auth/login/codigo` | desafio | Confere o código, abre a sessão e lembra o aparelho |
| `POST /api/auth/login/reenviar` | desafio | Envia outro código |
| `GET /api/auth/segundo-fator` | logado | Diz se é obrigatório e se está ligado |
| `PUT /api/auth/segundo-fator` | logado | Liga ou desliga, com a senha atual; 409 nos perfis obrigatórios |

## Fora desta entrega

Aplicativo autenticador, SMS, chave física, lista de aparelhos e tela para mudar quem é obrigado.

## Publicação

1. Conferir se as contas ADMIN, RH e FINANCEIRO têm e-mail que recebe mensagens e o limite diário do serviço de envio.
2. Migração antes do merge.
3. Depois do merge, encerrar as sessões abertas dos perfis obrigatórios.
