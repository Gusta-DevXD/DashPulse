# Histórico de alterações do cargo (RF16, passo 8)

## Contexto

Primeiro item do passo 8, junto com o dashboard, que terá o próprio documento. Ainda não há uso real do sistema; o histórico foi escolhido por ser pequeno e não depender de resposta da empresa.

Cada edição de cargo já grava na `LogAuditoria` como o cargo estava antes (`detalhes.anterior`), mas nada mostra isso.

## Objetivo

Na tela do cargo, mostrar o que mudou, quando e quem mudou.

## Caminhos considerados

- **Ler da auditoria (escolhido):** sem migração, e as edições antigas aparecem.
- Tabela nova `CargoHistorico`: repetiria os dados, pediria migração e começaria vazia.

## Regras

- Só `ADMIN` e `RH` veem (decisão do usuário; a tela do cargo já é só deles).
- `GET /api/cargos/:id/historico`; 404 se o cargo não existe.
- Cada entrada: `{ quando, autor (e-mail), acao: "CRIAR" | "EDITAR", mudancas }`, da mais nova para a mais antiga.
- O "depois" de uma edição é o "antes" da seguinte; na mais recente, é o cargo atual.
- Edição que não mudou nada não aparece.
- Edição antiga sem `anterior` (antes do commit `eff591f`): `mudancas: null`, mostrada como "Alterado (sem detalhes)", sem atribuir a ela nem à anterior uma mudança que não dá para saber.

## Tela

```text
Histórico de alterações
Quando            Quem             O que mudou
23/12 14:10       rh@empresa.com   Salário: de R$ 3.200,00 para R$ 3.500,00
20/12 09:02       admin@...        Carga: de 40 h para 44 h; Descrição alterada
18/12 11:30       admin@...        Cargo criado
```

## Fora desta entrega

Cargos excluídos, paginação (cargo muda pouco), histórico de cargo por colaborador, exportação.
