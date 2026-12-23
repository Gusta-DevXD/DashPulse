# Acesso do funcionário (RF42, passo 8)

## Contexto

O funcionário vai entrar no sistema para acompanhar o que é dele. Hoje tem "Meu ponto", a tela inicial, o calendário e a troca de senha; não vê o próprio cadastro, férias, faltas, vales nem pendências.

## Objetivo

Cada pessoa vê os próprios dados, sem alterar nada e sem nada acima do nível de um funcionário comum.

## Caminhos considerados

- **Módulo `/api/meu`, só de leitura (escolhido):** o colaborador sai do login, e o que o funcionário passa a acessar fica num lugar só. Em troca, repete algumas consultas dos outros módulos.
- Uma rota "meu" em cada módulo, como `/horas/meu-espelho`: espalha a regra de "só o próprio" por vários arquivos.
- Liberar as rotas atuais e filtrar no service: um filtro esquecido mostra os dados de todos.

## API

| Rota | Devolve |
|---|---|
| `GET /api/meu/dados` | cadastro, férias (saldo e histórico), faltas e vales |
| `GET /api/meu/pendencias?dias=` | os próprios vencimentos, pela mesma regra de `/pendencias` |

As duas valem para qualquer perfil. Nenhuma recebe `colaboradorId`. Usuário sem colaborador: 404.

## Regras

- **Cadastro:** nome, cargo, admissão, contrato, fim do estágio e salário. Sem CPF, e-mail e telefone.
- **Saldo de férias:** só CLT ativo, e só períodos com saldo e prazo aberto. Período vencido fica de fora, como nas pendências: se as férias antigas não foram lançadas, ele apareceria como não tirado.
- **Faltas:** data, se é justificada e o motivo escrito pelo RH.
- **Vales:** só de meses fechados, com o total e a data do pagamento.
- **Pendências:** inclui o próprio exame. Colaborador inativo: lista vazia.

## Telas

- "Meus dados" no menu, para todos os perfis.
- "Minhas pendências" (30 dias) na tela inicial do funcionário.

## Fora desta entrega

Anexos, resultados de exames, afastamentos, solicitações e notificações (RF43).
